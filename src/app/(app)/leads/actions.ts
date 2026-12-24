"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { can, getAppContext } from "@/lib/auth";
import type { ActionResult } from "@/components/action-form";
import { LEAD_STATUSES, SERVICES, SOURCES } from "@/lib/crm";

const opt = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));

export async function createLeadAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!can(ctx, "leads.write") || !can(ctx, "customers.write")) return { ok: false, message: "You don't have permission to add leads." };
  const parsed = z
    .object({
      full_name: z.string().trim().min(1, "Enter the customer's name.").max(160),
      phone: opt(32),
      email: z.string().trim().max(254).refine((v) => v === "" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Enter a valid email.").transform((v) => v || null),
      address_line: opt(255),
      service_type: z.enum(SERVICES),
      source: z.enum(SOURCES),
      urgency: z.enum(["low", "normal", "high", "emergency"]),
      summary: opt(4000),
    })
    .safeParse(Object.fromEntries(["full_name", "phone", "email", "address_line", "service_type", "source", "urgency", "summary"].map((k) => [k, String(fd.get(k) ?? "")])));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const d = parsed.data;
  const supabase = await createClient();
  const { data: customer, error: cErr } = await supabase
    .from("customers")
    .insert({ organization_id: ctx.org.id, full_name: d.full_name, phone: d.phone, email: d.email, address_line: d.address_line, source: d.source })
    .select("id")
    .single();
  if (cErr || !customer) return { ok: false, message: "We couldn't save the customer. Try again." };
  const { error } = await supabase.from("leads").insert({
    organization_id: ctx.org.id, customer_id: customer.id, service_type: d.service_type, source: d.source, urgency: d.urgency, summary: d.summary,
  });
  if (error) return { ok: false, message: "We couldn't save the lead. Try again." };
  revalidatePath("/leads");
  revalidatePath("/customers");
  return { ok: true, message: "Lead added." };
}

export async function updateLeadStatusAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!can(ctx, "leads.write")) return { ok: false, message: "You don't have permission to change leads." };
  const parsed = z.object({ id: z.string().uuid(), status: z.enum(LEAD_STATUSES) }).safeParse({ id: fd.get("id"), status: fd.get("status") });
  if (!parsed.success) return { ok: false, message: "Choose a valid stage." };
  const now = new Date().toISOString();
  const supabase = await createClient();
  const { error } = await supabase
    .from("leads")
    .update({
      status: parsed.data.status,
      won_at: parsed.data.status === "won" ? now : null,
      lost_at: parsed.data.status === "lost" ? now : null,
    })
    .eq("id", parsed.data.id)
    .eq("organization_id", ctx.org.id);
  if (error) return { ok: false, message: "We couldn't update the lead." };
  revalidatePath("/leads");
  revalidatePath("/dashboard");
  return { ok: true, message: "Lead updated." };
}
