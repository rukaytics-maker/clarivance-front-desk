"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_ORG_COOKIE } from "@/lib/auth";
import type { ActionResult } from "@/components/action-form";

export async function createCompanyAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = z.string().trim().min(2, "Enter your company name.").max(120).safeParse(fd.get("name"));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_organization", { p_name: parsed.data });
  if (error || !data) return { ok: false, message: error?.message ?? "We couldn't create the company. Try again." };
  (await cookies()).set(ACTIVE_ORG_COOKIE, data as string, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/dashboard?welcome=1");
}
