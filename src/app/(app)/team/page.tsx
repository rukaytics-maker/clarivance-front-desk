import type { Metadata } from "next";
import Link from "next/link";
import { History, Mail, ShieldCheck } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, PageHeader, buttonClass } from "@/components/ui";
import { can, getAppContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { shortDate } from "@/lib/format";
import { InviteForm, MemberActions, RevokeInvite, RoleSelect, type RoleOption } from "./team-forms";

export const metadata: Metadata = { title: "Team Management" };

type MemberRow = {
  id: string; role_key: string; status: string; created_at: string;
  user: { id: string; email: string; full_name: string | null } | null;
};

export default async function TeamPage() {
  const ctx = await getAppContext();
  const manage = can(ctx, "team.manage");
  const supabase = await createClient();

  const [{ data: members }, { data: roles }, { data: invites }, { data: perms }] = await Promise.all([
    supabase.from("memberships").select("id, role_key, status, created_at, user:users(id, email, full_name)").eq("organization_id", ctx.org.id).order("created_at"),
    supabase.from("roles").select("key, name, description, rank").eq("is_platform_role", false).order("rank", { ascending: false }),
    manage
      ? supabase.from("invitations").select("id, email, role_key, expires_at, created_at").eq("organization_id", ctx.org.id).is("accepted_at", null).is("revoked_at", null).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as { id: string; email: string; role_key: string; expires_at: string }[] }),
    supabase.from("role_permissions").select("role_key, permission"),
  ]);

  const myRank = ctx.user.isSuperAdmin || ctx.role.key === "owner" ? 100 : (roles ?? []).find((r) => r.key === ctx.role.key)?.rank ?? 0;
  const assignable: RoleOption[] = (roles ?? []).filter((r) => myRank >= 50 || r.rank < myRank).map((r) => ({ key: r.key, name: r.name }));
  const roleName = (k: string) => roles?.find((r) => r.key === k)?.name ?? k;
  const rankOf = (k: string) => roles?.find((r) => r.key === k)?.rank ?? 0;
  const rows = (members ?? []) as unknown as MemberRow[];

  return (
    <>
      <PageHeader
        title="Team Management"
        description="Invite your staff, set their roles and control what each person can see and do."
        actions={can(ctx, "audit.read") ? <Link href="/team/activity" className={buttonClass("secondary")}><History className="h-4 w-4" />Activity history</Link> : undefined}
      />

      {manage && (
        <Card className="mb-6">
          <CardHeader title="Invite a team member" description="They'll create an account (or sign in) with this email and join this company." />
          <div className="p-5"><InviteForm roles={assignable} /></div>
        </Card>
      )}

      <Card className="mb-6 overflow-hidden">
        <CardHeader title={`Members (${rows.length})`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-5 py-2.5 font-semibold">Person</th><th className="px-5 py-2.5 font-semibold">Role</th><th className="px-5 py-2.5 font-semibold">Joined</th><th className="px-5 py-2.5" /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((m) => {
                const isMe = m.user?.id === ctx.user.id;
                const canEdit = manage && !isMe && (myRank >= 50 || rankOf(m.role_key) < myRank);
                return (
                  <tr key={m.id} className="align-middle">
                    <td className="px-5 py-3">
                      <p className="font-medium text-ink">{m.user?.full_name || m.user?.email}{isMe && <span className="ml-2 text-xs text-muted">(you)</span>}</p>
                      <p className="text-xs text-muted">{m.user?.email}</p>
                    </td>
                    <td className="px-5 py-3">
                      {canEdit ? <RoleSelect id={m.id} current={m.role_key} roles={assignable.some((r) => r.key === m.role_key) ? assignable : [{ key: m.role_key, name: roleName(m.role_key) }, ...assignable]} /> : <Badge tone="brand">{roleName(m.role_key)}</Badge>}
                      {m.status === "disabled" && <Badge tone="warning" className="ml-2">Access paused</Badge>}
                    </td>
                    <td className="px-5 py-3 text-muted">{shortDate(m.created_at, ctx.org.timezone)}</td>
                    <td className="px-5 py-3 text-right">{canEdit && <MemberActions id={m.id} status={m.status} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {manage && (
        <Card className="mb-6">
          <CardHeader title="Pending invitations" />
          {invites && invites.length > 0 ? (
            <ul className="divide-y divide-line">
              {invites.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                  <span><span className="font-medium">{i.email}</span> <span className="text-muted">· {roleName(i.role_key)} · expires {shortDate(i.expires_at, ctx.org.timezone)}</span></span>
                  <RevokeInvite id={i.id} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Mail} title="No pending invitations" description="Invitations you create appear here until they're accepted, cancelled or expire." />
          )}
        </Card>
      )}

      <Card>
        <CardHeader title="Roles and permissions" description="Enforced by the database for every request, not just hidden in the menu." />
        <div className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-5">
          {(roles ?? []).map((r) => (
            <div key={r.key} className="bg-white p-4">
              <p className="flex items-center gap-1.5 font-semibold"><ShieldCheck className="h-4 w-4 text-brand-500" />{r.name}</p>
              <p className="mt-1 text-xs text-muted">{r.description}</p>
              <p className="mt-2 text-xs text-ink">{(perms ?? []).filter((p) => p.role_key === r.key).length} permissions</p>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
