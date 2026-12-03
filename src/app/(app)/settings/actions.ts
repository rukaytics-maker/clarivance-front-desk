"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { can, getAppContext } from "@/lib/auth";
import type { ActionResult } from "@/components/action-form";

const opt = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));

const companySchema = z.object({
  name: z.string().trim().min(2, "Company name must be at least 2 characters.").max(120),
  phone: opt(32),
  email: z.string().trim().max(254).refine((v) => v === "" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Enter a valid company email.").transform((v) => v || null),
  website: z.string().trim().max(255).refine((v) => v === "" || /^https?:\/\/[^\s]+$/.test(v), "Website must start with http:// or https://").transform((v) => v || null),
  address_line: opt(255),
  city: opt(120),
  state: opt(120),
  postal_code: opt(20),
  timezone: z.string().refine((tz) => Intl.supportedValuesOf("timeZone").includes(tz), "Choose a valid time zone."),
  currency: z.enum(["USD", "CAD", "GBP", "EUR", "NGN", "AUD"]),
  service_area: opt(500),
  brand_color: z.string().trim().refine((v) => v === "" || /^#[0-9a-fA-F]{6}$/.test(v), "Use a colour like #5a45e0.").transform((v) => v || null),
});

export async function updateCompanyAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!can(ctx, "org.manage")) return { ok: false, message: "Only the owner can edit the company profile." };
  const parsed = companySchema.safeParse(Object.fromEntries(Object.keys(companySchema.shape).map((k) => [k, String(fd.get(k) ?? "")])));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("organizations").update(parsed.data).eq("id", ctx.org.id);
  if (error) return { ok: false, message: "We couldn't save the company profile. Try again." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Company profile saved." };
}

export async function updateProfileAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  const parsed = z
    .object({ full_name: z.string().trim().min(2, "Enter your full name.").max(120), phone: opt(32) })
    .safeParse({ full_name: fd.get("full_name"), phone: String(fd.get("phone") ?? "") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("users").update(parsed.data).eq("id", ctx.user.id);
  if (error) return { ok: false, message: "We couldn't save your profile. Try again." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Your profile was saved." };
}
