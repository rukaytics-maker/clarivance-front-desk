"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { can, getAppContext } from "@/lib/auth";
import type { ActionResult } from "@/components/action-form";
import { createAdminClient } from "@/lib/supabase/admin";
import { deliverStaffReply } from "@/lib/front-desk/channels";

const opt = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));

const settingsSchema = z.object({
  assistant_name: z.string().trim().min(1, "Give the assistant a name.").max(60),
  greeting: z.string().trim().min(1, "Write a greeting.").max(500),
  business_hours: opt(500),
  services: opt(2000),
  emergency_phone: opt(32),
  extra_instructions: opt(2000),
});

export async function updateFrontDeskAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!can(ctx, "integrations.manage")) return { ok: false, message: "Only an owner or manager can change the front desk." };
  const parsed = settingsSchema.safeParse(Object.fromEntries(Object.keys(settingsSchema.shape).map((k) => [k, String(fd.get(k) ?? "")])));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase
    .from("front_desk_settings")
    .update({ ...parsed.data, widget_enabled: fd.get("widget_enabled") === "on", ai_enabled: fd.get("ai_enabled") === "on" })
    .eq("organization_id", ctx.org.id);
  if (error) return { ok: false, message: "We couldn't save the front desk settings. Try again." };
  revalidatePath("/front-desk");
  return { ok: true, message: "Front desk settings saved." };
}

const CATEGORIES = ["services", "pricing", "warranty", "insurance", "financing", "hours", "service_area", "process", "policy", "other"] as const;

export async function addKnowledgeAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!can(ctx, "knowledge.write")) return { ok: false, message: "You don't have permission to edit the knowledge base." };
  const parsed = z
    .object({
      category: z.enum(CATEGORIES),
      title: z.string().trim().min(1, "Add a short title.").max(200),
      content: z.string().trim().min(1, "Add the answer the assistant should give.").max(8000),
    })
    .safeParse({ category: fd.get("category"), title: fd.get("title"), content: fd.get("content") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("knowledge_base").insert({ ...parsed.data, organization_id: ctx.org.id });
  if (error) return { ok: false, message: "We couldn't save that entry. Try again." };
  revalidatePath("/front-desk");
  return { ok: true, message: "Added to the knowledge base." };
}

export async function deleteKnowledgeAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!can(ctx, "knowledge.write")) return { ok: false, message: "You don't have permission to edit the knowledge base." };
  const id = z.string().uuid().safeParse(fd.get("id"));
  if (!id.success) return { ok: false, message: "Entry not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("knowledge_base").delete().eq("id", id.data).eq("organization_id", ctx.org.id);
  if (error) return { ok: false, message: "We couldn't remove that entry." };
  revalidatePath("/front-desk");
  return { ok: true, message: "Entry removed." };
}

export async function staffReplyAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!can(ctx, "conversations.write")) return { ok: false, message: "You don't have permission to reply to chats." };
  const parsed = z
    .object({ id: z.string().uuid(), body: z.string().trim().min(1, "Write a message first.").max(4000), internal: z.boolean() })
    .safeParse({ id: fd.get("id"), body: fd.get("body"), internal: fd.get("internal") === "on" });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("staff_reply", { p_conversation: parsed.data.id, p_body: parsed.data.body, p_internal: parsed.data.internal });
  if (error) return { ok: false, message: "We couldn't send that message. Try again." };
  revalidatePath(`/front-desk/${parsed.data.id}`);
  if (parsed.data.internal) return { ok: true, message: "Note saved." };
  // Text message and Messenger chats also need the reply delivered to the customer's phone or Facebook.
  const admin = createAdminClient();
  if (admin) {
    const sent = await deliverStaffReply(admin, parsed.data.id, parsed.data.body);
    if (sent.error) return { ok: false, message: `Saved, but it couldn't be delivered: ${sent.error}` };
  }
  return { ok: true, message: "Reply sent. The AI has stepped back from this chat." };
}

export async function setHandlerAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!can(ctx, "conversations.write")) return { ok: false, message: "You don't have permission to change this chat." };
  const parsed = z
    .object({ id: z.string().uuid(), handled_by: z.enum(["ai", "human"]), status: z.enum(["open", "pending", "closed"]) })
    .safeParse({ id: fd.get("id"), handled_by: fd.get("handled_by"), status: fd.get("status") });
  if (!parsed.success) return { ok: false, message: "Choose a valid option." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("conversations")
    .update({ handled_by: parsed.data.handled_by, status: parsed.data.status, unread_count: 0 })
    .eq("id", parsed.data.id)
    .eq("organization_id", ctx.org.id);
  if (error) return { ok: false, message: "We couldn't update this chat." };
  revalidatePath(`/front-desk/${parsed.data.id}`);
  revalidatePath("/front-desk");
  return { ok: true, message: parsed.data.handled_by === "ai" ? "The AI will answer new messages in this chat." : "You're handling this chat. The AI won't reply." };
}
