"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACTIVE_ORG_COOKIE, getAppContext } from "@/lib/auth";

export async function switchOrganizationAction(fd: FormData) {
  const ctx = await getAppContext();
  const orgId = String(fd.get("organizationId") ?? "");
  // Only switch to a company the user actually belongs to.
  if (!ctx.memberships.some((m) => m.organization.id === orgId)) redirect("/dashboard");
  (await cookies()).set(ACTIVE_ORG_COOKIE, orgId, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/dashboard");
}
