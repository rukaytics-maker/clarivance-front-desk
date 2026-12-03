"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAppContext, can } from "@/lib/auth";
import { siteUrl } from "@/lib/env";
import type { ActionResult } from "@/components/action-form";

const ROLE_KEYS = ["owner", "manager", "sales_rep", "inspector", "employee"] as const;
const uuid = z.string().uuid();

async function guard() {
  const ctx = await getAppContext();
  if (!can(ctx, "team.manage")) return { ctx, denied: { ok: false, message: "Your role can't manage the team." } as ActionResult };
  return { ctx, denied: null };
}

export async function inviteAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { ctx, denied } = await guard();
  if (denied) return denied;
  const parsed = z
    .object({ email: z.string().trim().toLowerCase().email("Enter a valid email address."), role: z.enum(ROLE_KEYS) })
    .safeParse({ email: fd.get("email"), role: fd.get("role") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_invitation", { p_org: ctx.org.id, p_email: parsed.data.email, p_role: parsed.data.role });
  if (error || !data) return { ok: false, message: error?.message ?? "We couldn't create the invitation." };
  revalidatePath("/team");
  return {
    ok: true,
    message: `Invitation created for ${parsed.data.email}. Copy the link below and send it to them.`,
    data: { link: `${siteUrl}/invite/${data}`, email: parsed.data.email },
  };
}

export async function revokeInviteAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { denied } = await guard();
  if (denied) return denied;
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { ok: false, message: "Invitation not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_invitation", { p_invitation: id.data });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/team");
  return { ok: true, message: "Invitation cancelled." };
}

export async function changeRoleAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { denied } = await guard();
  if (denied) return denied;
  const parsed = z.object({ id: uuid, role: z.enum(ROLE_KEYS) }).safeParse({ id: fd.get("id"), role: fd.get("role") });
  if (!parsed.success) return { ok: false, message: "Choose a valid role." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_member_role", { p_membership: parsed.data.id, p_role: parsed.data.role });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/team");
  return { ok: true, message: "Role updated." };
}

export async function setStatusAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { denied } = await guard();
  if (denied) return denied;
  const parsed = z.object({ id: uuid, status: z.enum(["active", "disabled"]) }).safeParse({ id: fd.get("id"), status: fd.get("status") });
  if (!parsed.success) return { ok: false, message: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_member_status", { p_membership: parsed.data.id, p_status: parsed.data.status });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/team");
  return { ok: true, message: parsed.data.status === "disabled" ? "Access paused. They can't sign in to this company until you re-enable them." : "Access restored." };
}

export async function removeMemberAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { denied } = await guard();
  if (denied) return denied;
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { ok: false, message: "Member not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_member", { p_membership: id.data });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/team");
  return { ok: true, message: "Removed from the company. Their past activity stays in the audit log." };
}
