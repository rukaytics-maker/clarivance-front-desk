"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth";
import { siteUrl } from "@/lib/env";
import type { ActionResult } from "@/components/action-form";

const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);
const password = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(128, "Use at most 128 characters.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/[0-9]/, "Include at least one number.");

function firstError(e: z.ZodError) {
  return e.issues[0]?.message ?? "Check the form and try again.";
}

export async function signInAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = z.object({ email, password: z.string().min(1, "Enter your password.") }).safeParse({
    email: fd.get("email"),
    password: fd.get("password"),
  });
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    // Same message for unknown email and wrong password, so accounts can't be probed.
    if (error.code === "email_not_confirmed") return { ok: false, message: "Confirm your email first. Check your inbox for the link." };
    if (error.status === 429) return { ok: false, message: "Too many attempts. Wait a minute and try again." };
    return { ok: false, message: "Email or password is incorrect." };
  }
  redirect(safeNext(fd.get("next") as string | null));
}

export async function signUpAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ fullName: z.string().trim().min(2, "Enter your full name.").max(120), email, password })
    .safeParse({ fullName: fd.get("fullName"), email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const next = safeNext(fd.get("next") as string | null, "/onboarding");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${siteUrl}/auth/confirm?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    if (error.status === 429) return { ok: false, message: "Too many sign-ups from here. Wait a few minutes." };
    if (error.code === "weak_password") return { ok: false, message: "Choose a stronger password." };
    return { ok: false, message: "We couldn't create the account. Check the details and try again." };
  }
  if (data.session) redirect(next);
  return { ok: true, message: "Check your email for a confirmation link to finish signing up." };
}

export async function forgotPasswordAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = email.safeParse(fd.get("email"));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${siteUrl}/auth/confirm?next=/reset-password`,
  });
  if (error?.status === 429) return { ok: false, message: "Too many requests. Wait a minute and try again." };
  // Same answer whether or not the account exists.
  return { ok: true, message: "If that email has an account, a reset link is on its way." };
}

export async function resetPasswordAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ password, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { message: "The two passwords don't match." })
    .safeParse({ password: fd.get("password"), confirm: fd.get("confirm") });
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Your reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, message: error.code === "same_password" ? "Choose a password you haven't used here before." : "We couldn't update the password. Try again." };
  redirect("/dashboard?passwordUpdated=1");
}
