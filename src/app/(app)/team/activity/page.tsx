import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { Card, EmptyState, PageHeader, buttonClass } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Activity history" };

const PAGE = 50;
const LABELS: Record<string, string> = {
  organizations: "Company", memberships: "Team member", invitations: "Invitation", customers: "Customer", leads: "Lead",
  estimates: "Estimate", estimate_items: "Estimate line", appointments: "Appointment", inspections: "Inspection",
  projects: "Project", knowledge_base: "Knowledge base", automation_workflows: "Automation", whatsapp_integrations: "WhatsApp", subscriptions: "Subscription",
};

function describe(action: string, changes: Record<string, unknown> | null) {
  if (action !== "update" || !changes) return action === "create" || action === "insert" ? "created" : action === "delete" ? "deleted" : action;
  const fields = Object.keys(changes).filter((k) => !["updated_at"].includes(k)).map((k) => k.replace(/_/g, " "));
  return `changed ${fields.slice(0, 4).join(", ")}${fields.length > 4 ? "…" : ""}`;
}

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const ctx = await requirePermission("audit.read");
  const page = Math.max(0, Number((await searchParams).page ?? 0) || 0);
  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("audit_logs")
    .select("id, action, entity_type, changes, created_at, actor:users(full_name, email)")
    .eq("organization_id", ctx.org.id)
    .order("created_at", { ascending: false })
    .range(page * PAGE, page * PAGE + PAGE);
  const list = (rows ?? []).slice(0, PAGE) as unknown as { id: number; action: string; entity_type: string; changes: Record<string, unknown> | null; created_at: string; actor: { full_name: string | null; email: string } | null }[];
  const more = (rows ?? []).length > PAGE;

  return (
    <>
      <PageHeader title="Activity history" description="Every change to company records, who made it and when. Entries can't be edited or deleted." actions={<Link href="/team" className={buttonClass("secondary")}>Back to team</Link>} />
      <Card>
        {list.length === 0 ? (
          <EmptyState icon={History} title="No activity yet" description="Changes to your company, team and records will be listed here." />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3 text-sm">
                <span>
                  <span className="font-medium">{r.actor?.full_name || r.actor?.email || "System"}</span>{" "}
                  <span className="text-muted">{describe(r.action, r.changes)}</span>{" "}
                  <span className="font-medium">{LABELS[r.entity_type] ?? r.entity_type}</span>
                </span>
                <time className="text-xs text-muted" dateTime={r.created_at}>{dateTime(r.created_at, ctx.org.timezone)}</time>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <div className="mt-4 flex justify-between">
        {page > 0 ? <Link className={buttonClass("secondary", "sm")} href={`/team/activity?page=${page - 1}`}>Newer</Link> : <span />}
        {more && <Link className={buttonClass("secondary", "sm")} href={`/team/activity?page=${page + 1}`}>Older</Link>}
      </div>
    </>
  );
}
