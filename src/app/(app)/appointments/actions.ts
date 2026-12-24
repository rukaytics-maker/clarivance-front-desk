"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { can, getAppContext } from "@/lib/auth";
import type { ActionResult } from "@/components/action-form";

/** Converts a "YYYY-MM-DDTHH:mm" wall-clock time in the company's time zone to an ISO instant. */
function zonedToIso(local: string, timeZone: string) {
  const [d, t] = local.split("T");
  const [y, mo, da] = d.split("-").map(Number);
  const [h, mi] = t.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, da, h, mi);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    .formatToParts(new Date(guess))
    .reduce<Record<string, number>>((a, p) => (p.type === "literal" ? a : { ...a, [p.type]: Number(p.value) }), {});
  const asZone = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return new Date(guess - (asZone - guess)).toISOString();
}

export async function scheduleAppointmentAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!can(ctx, "appointments.write")) return { ok: false, message: "You don't have permission to schedule appointments." };
  const parsed = z
    .object({
      id: z.string().uuid(),
      starts_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a date and time."),
      duration: z.coerce.number().int().min(15).max(480),
    })
    .safeParse({ id: fd.get("id"), starts_at: fd.get("starts_at"), duration: fd.get("duration") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const starts = zonedToIso(parsed.data.starts_at, ctx.org.timezone);
  if (new Date(starts).getTime() < Date.now() - 60_000) return { ok: false, message: "Choose a time in the future." };
  const ends = new Date(new Date(starts).getTime() + parsed.data.duration * 60_000).toISOString();
  const supabase = await createClient();
  const { data: appt, error } = await supabase
    .from("appointments")
    .update({ starts_at: starts, ends_at: ends, status: "scheduled" })
    .eq("id", parsed.data.id)
    .eq("organization_id", ctx.org.id)
    .select("lead_id")
    .single();
  if (error) return { ok: false, message: "We couldn't schedule that appointment." };
  await supabase.from("inspections").update({ status: "scheduled" }).eq("appointment_id", parsed.data.id).eq("organization_id", ctx.org.id);
  if (appt?.lead_id && can(ctx, "leads.write")) {
    await supabase.from("leads").update({ status: "inspection_scheduled" }).eq("id", appt.lead_id).eq("organization_id", ctx.org.id).in("status", ["new", "contacted", "qualified", "inspection_requested"]);
  }
  revalidatePath("/appointments");
  revalidatePath("/leads");
  return { ok: true, message: "Appointment scheduled. Remember to confirm the time with the customer." };
}

export async function setAppointmentStatusAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!can(ctx, "appointments.write")) return { ok: false, message: "You don't have permission to change appointments." };
  const parsed = z
    .object({ id: z.string().uuid(), status: z.enum(["completed", "cancelled", "no_show"]) })
    .safeParse({ id: fd.get("id"), status: fd.get("status") });
  if (!parsed.success) return { ok: false, message: "Choose a valid status." };
  const supabase = await createClient();
  const { error } = await supabase.from("appointments").update({ status: parsed.data.status }).eq("id", parsed.data.id).eq("organization_id", ctx.org.id);
  if (error) return { ok: false, message: "We couldn't update that appointment." };
  const inspectionStatus = parsed.data.status === "completed" ? "completed" : "cancelled";
  await supabase.from("inspections").update({ status: inspectionStatus, completed_at: inspectionStatus === "completed" ? new Date().toISOString() : null })
    .eq("appointment_id", parsed.data.id).eq("organization_id", ctx.org.id);
  revalidatePath("/appointments");
  return { ok: true, message: "Appointment updated." };
}
