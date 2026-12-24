"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptSecret, encryptionConfigured } from "@/lib/crypto";
import { can, getAppContext } from "@/lib/auth";
import type { ActionResult } from "@/components/action-form";

/** Insert or update this company's row for a channel (no upsert: the client may not update organization_id/channel). */
async function saveChannel(orgId: string, channel: "sms" | "messenger", externalId: string, displayName: string | null) {
  const supabase = await createClient();
  const { data: existing } = await supabase.from("channel_integrations").select("id").eq("organization_id", orgId).eq("channel", channel).maybeSingle();
  const res = existing
    ? await supabase.from("channel_integrations").update({ external_id: externalId, display_name: displayName, enabled: true }).eq("id", existing.id).select("id").single()
    : await supabase.from("channel_integrations").insert({ organization_id: orgId, channel, external_id: externalId, display_name: displayName, enabled: true }).select("id").single();
  return { id: res.data?.id as string | undefined, error: res.error };
}

export async function connectSmsAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!can(ctx, "integrations.manage")) return { ok: false, message: "Only an owner or manager can connect channels." };
  const raw = String(fd.get("number") ?? "").replace(/[\s().-]/g, "");
  const number = raw.startsWith("+") ? raw : `+1${raw}`;
  if (!/^\+[1-9][0-9]{6,14}$/.test(number)) return { ok: false, message: "Enter the Twilio number with country code, e.g. +15125550100." };
  const { error } = await saveChannel(ctx.org.id, "sms", number, null);
  if (error) return { ok: false, message: error.code === "23505" ? "That number is already connected to another company." : "We couldn't save the number." };
  revalidatePath("/integrations");
  return { ok: true, message: "Text number saved. Point the number's webhook at the address shown, then send it a test text." };
}

export async function connectMessengerAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!can(ctx, "integrations.manage")) return { ok: false, message: "Only an owner or manager can connect channels." };
  const parsed = z
    .object({
      page_id: z.string().trim().regex(/^[0-9]{5,32}$/, "The Page ID is a long number from your Facebook Page's About section."),
      page_name: z.string().trim().max(120),
      token: z.string().trim().min(20, "Paste the Page access token.").max(1000),
    })
    .safeParse({ page_id: fd.get("page_id"), page_name: fd.get("page_name") ?? "", token: fd.get("token") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const admin = createAdminClient();
  if (!admin || !encryptionConfigured()) return { ok: false, message: "The server isn't set up for Messenger yet (secret key or encryption key missing)." };
  const { id: rowId, error } = await saveChannel(ctx.org.id, "messenger", parsed.data.page_id, parsed.data.page_name || null);
  const row = rowId ? { id: rowId } : null;
  if (error || !row) return { ok: false, message: error?.code === "23505" ? "That Page is already connected to another company." : "We couldn't save the Page." };
  const { error: secretError } = await admin.rpc("channel_set_secret", { p_integration: row.id, p_ciphertext: encryptSecret(parsed.data.token) });
  if (secretError) return { ok: false, message: "We couldn't store the token securely. Try again." };
  revalidatePath("/integrations");
  return { ok: true, message: "Facebook Page connected. Send it a test message from another account." };
}

export async function toggleChannelAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!can(ctx, "integrations.manage")) return { ok: false, message: "Only an owner or manager can change channels." };
  const id = z.string().uuid().safeParse(fd.get("id"));
  if (!id.success) return { ok: false, message: "Channel not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("channel_integrations").update({ enabled: fd.get("enabled") === "true" }).eq("id", id.data).eq("organization_id", ctx.org.id);
  if (error) return { ok: false, message: "We couldn't update the channel." };
  revalidatePath("/integrations");
  return { ok: true, message: fd.get("enabled") === "true" ? "Channel switched on." : "Channel switched off." };
}
