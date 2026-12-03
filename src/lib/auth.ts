import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const ACTIVE_ORG_COOKIE = "cv_org";

export type Organization = {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  status: "trial" | "active" | "suspended" | "cancelled";
  trial_ends_at: string | null;
  timezone: string;
  currency: string;
};

export type Membership = {
  id: string;
  role_key: string;
  status: string;
  organization: Organization;
};

export type AppContext = {
  user: { id: string; email: string; fullName: string | null; isSuperAdmin: boolean };
  memberships: Membership[];
  org: Organization;
  role: { key: string; name: string };
  permissions: Set<string>;
};

/** Only allow same-site relative redirects (blocks open-redirects like //evil.com). */
export function safeNext(next: string | null | undefined, fallback = "/dashboard") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

export const getSessionUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

/**
 * Loads the signed-in user, their companies and the active company with its
 * permissions. Redirects to login or onboarding when needed. Data access still
 * goes through RLS; this is for the UI and early, friendly errors.
 */
export const getAppContext = cache(async (): Promise<AppContext> => {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const [{ data: profile }, { data: rows }] = await Promise.all([
    supabase.from("users").select("id, email, full_name, is_super_admin").eq("id", user.id).single(),
    supabase
      .from("memberships")
      .select("id, role_key, status, organization:organizations(id, name, slug, logo_url, status, trial_ends_at, timezone, currency)")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("created_at"),
  ]);

  const memberships = ((rows ?? []) as unknown as Membership[]).filter(
    (m) => m.organization && m.organization.status !== "cancelled",
  );
  if (memberships.length === 0) redirect("/onboarding");

  const cookieStore = await cookies();
  const wanted = cookieStore.get(ACTIVE_ORG_COOKIE)?.value;
  const active = memberships.find((m) => m.organization.id === wanted) ?? memberships[0];

  const [{ data: perms }, { data: role }] = await Promise.all([
    supabase.from("role_permissions").select("permission").eq("role_key", active.role_key),
    supabase.from("roles").select("key, name").eq("key", active.role_key).single(),
  ]);

  return {
    user: {
      id: user.id,
      email: profile?.email ?? user.email ?? "",
      fullName: profile?.full_name ?? null,
      isSuperAdmin: Boolean(profile?.is_super_admin),
    },
    memberships,
    org: active.organization,
    role: role ?? { key: active.role_key, name: active.role_key },
    permissions: new Set((perms ?? []).map((p) => p.permission as string)),
  };
});

export function can(ctx: AppContext, permission: string) {
  return ctx.user.isSuperAdmin || ctx.permissions.has(permission);
}

/** For pages and actions that need a permission: stops early with a clear page instead of an empty table. */
export async function requirePermission(permission: string) {
  const ctx = await getAppContext();
  if (!can(ctx, permission)) redirect("/dashboard?denied=1");
  return ctx;
}
