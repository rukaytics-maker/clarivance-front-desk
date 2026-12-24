import type { Metadata } from "next";
import Link from "next/link";
import {
  MessageSquare, UserPlus, BadgeCheck, UserX, ClipboardList, CalendarClock, FileClock, FileCheck2,
  HardHat, CheckCircle2, Wallet, TrendingUp, Percent, BarChart3,
} from "lucide-react";
import { Card, CardHeader, EmptyState, Notice, PageHeader, cx, buttonClass } from "@/components/ui";
import { getAppContext, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { money } from "@/lib/format";

export const metadata: Metadata = { title: "Overview" };

const RANGES = [
  { key: "today", label: "Today", days: 0 },
  { key: "7d", label: "Last 7 days", days: 7 },
  { key: "30d", label: "Last 30 days", days: 30 },
  { key: "90d", label: "Last 90 days", days: 90 },
] as const;

function resolveRange(sp: { range?: string; from?: string; to?: string }) {
  const now = new Date();
  if (sp.range === "custom" && sp.from && sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) {
    const from = new Date(sp.from + "T00:00:00Z");
    const to = new Date(sp.to + "T23:59:59Z");
    if (!isNaN(+from) && !isNaN(+to) && from <= to) return { key: "custom", from, to, label: `${sp.from} to ${sp.to}` };
  }
  const r = RANGES.find((x) => x.key === sp.range) ?? RANGES[2];
  const from = new Date(now);
  if (r.days === 0) from.setUTCHours(0, 0, 0, 0);
  else from.setUTCDate(from.getUTCDate() - r.days);
  return { key: r.key, from, to: now, label: r.label };
}

type Overview = Partial<Record<
  | "enquiries" | "new_leads" | "qualified_leads" | "unqualified_leads" | "total_leads" | "won_leads" | "pipeline_cents"
  | "pending_inspections" | "upcoming_appointments" | "pending_estimates" | "approved_estimates"
  | "active_projects" | "completed_projects" | "revenue_cents", number>>;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string; welcome?: string; joined?: string; denied?: string; passwordUpdated?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await getAppContext();
  const range = resolveRange(sp);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("organization_overview", {
    p_org: ctx.org.id,
    p_from: range.from.toISOString(),
    p_to: range.to.toISOString(),
  });
  const o = (data ?? {}) as Overview;
  const cur = ctx.org.currency;
  const conversion = o.total_leads ? Math.round(((o.won_leads ?? 0) / o.total_leads) * 100) : null;

  type Stat = { label: string; value: string; icon: typeof MessageSquare; show: boolean; hint?: string };
  const stats: Stat[] = [
    { label: "Total enquiries", value: String(o.enquiries ?? 0), icon: MessageSquare, show: o.enquiries !== undefined },
    { label: "New leads", value: String(o.new_leads ?? 0), icon: UserPlus, show: o.new_leads !== undefined },
    { label: "Qualified leads", value: String(o.qualified_leads ?? 0), icon: BadgeCheck, show: o.qualified_leads !== undefined },
    { label: "Unqualified leads", value: String(o.unqualified_leads ?? 0), icon: UserX, show: o.unqualified_leads !== undefined },
    { label: "Pending inspections", value: String(o.pending_inspections ?? 0), icon: ClipboardList, show: o.pending_inspections !== undefined, hint: "All open" },
    { label: "Upcoming appointments", value: String(o.upcoming_appointments ?? 0), icon: CalendarClock, show: o.upcoming_appointments !== undefined, hint: "From now" },
    { label: "Pending estimates", value: String(o.pending_estimates ?? 0), icon: FileClock, show: o.pending_estimates !== undefined, hint: "All open" },
    { label: "Approved estimates", value: String(o.approved_estimates ?? 0), icon: FileCheck2, show: o.approved_estimates !== undefined },
    { label: "Active projects", value: String(o.active_projects ?? 0), icon: HardHat, show: o.active_projects !== undefined, hint: "All open" },
    { label: "Completed projects", value: String(o.completed_projects ?? 0), icon: CheckCircle2, show: o.completed_projects !== undefined },
    { label: "Revenue pipeline", value: money(o.pipeline_cents, cur), icon: Wallet, show: o.pipeline_cents !== undefined, hint: "Open leads" },
    { label: "Revenue (completed)", value: money(o.revenue_cents, cur), icon: TrendingUp, show: o.revenue_cents !== undefined },
    { label: "Lead conversion", value: conversion === null ? "–" : `${conversion}%`, icon: Percent, show: o.total_leads !== undefined, hint: "Won ÷ all leads" },
  ];
  const visible = stats.filter((s) => s.show);
  const hasAnyData = Object.entries(o).some(([, v]) => typeof v === "number" && v > 0);

  return (
    <>
      <PageHeader
        title={`Good to see you${ctx.user.fullName ? `, ${ctx.user.fullName.split(" ")[0]}` : ""}`}
        description={`${ctx.org.name} · ${range.label}. Every number here is counted from your records.`}
      />

      <div className="mb-5 space-y-3">
        {sp.welcome && <Notice tone="success">Your workspace is ready. Next: invite your team and fill in your company profile.</Notice>}
        {sp.joined && <Notice tone="success">You&apos;ve joined {ctx.org.name}.</Notice>}
        {sp.passwordUpdated && <Notice tone="success">Your password was updated.</Notice>}
        {sp.denied && <Notice tone="warning">Your role doesn&apos;t have access to that page. Ask an owner or manager if you need it.</Notice>}
        {error && <Notice tone="error">We couldn&apos;t load your numbers just now. Refresh to try again.</Notice>}
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-2" role="group" aria-label="Date range">
        {RANGES.map((r) => (
          <Link key={r.key} href={`/dashboard?range=${r.key}`} scroll={false}
            className={cx("rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
              range.key === r.key ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-muted hover:text-ink")}>
            {r.label}
          </Link>
        ))}
        <form className="flex flex-wrap items-center gap-2" action="/dashboard">
          <input type="hidden" name="range" value="custom" />
          <label className="sr-only" htmlFor="from">From</label>
          <input id="from" name="from" type="date" required defaultValue={sp.from} className="h-9 rounded-lg border border-line bg-white px-2 text-sm" />
          <span className="text-sm text-muted">to</span>
          <label className="sr-only" htmlFor="to">To</label>
          <input id="to" name="to" type="date" required defaultValue={sp.to} className="h-9 rounded-lg border border-line bg-white px-2 text-sm" />
          <button className={buttonClass(range.key === "custom" ? "primary" : "secondary", "sm")}>Apply</button>
        </form>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {visible.map((s) => (
          <Card key={s.label} className="p-5 animate-fade-in">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-muted">{s.label}</p>
              <s.icon className="h-4 w-4 text-brand-500" aria-hidden />
            </div>
            <p className="mt-2 text-[28px] font-semibold tracking-tight tabular-nums text-ink">{s.value}</p>
            {s.hint && <p className="mt-0.5 text-xs text-muted">{s.hint}</p>}
          </Card>
        ))}
      </div>

      {!hasAnyData && (
        <Card className="mt-6">
          <CardHeader title="Charts and activity" description="Revenue trend, lead funnel, sources and recent activity." />
          <EmptyState
            icon={BarChart3}
            title="No records yet"
            description="Leads arrive when visitors book through your website chat, text or Messenger, or when you add them in Leads. Charts are drawn from those real records."
            action={can(ctx, "team.manage") ? <Link href="/team" className={buttonClass("secondary")}>Invite your team meanwhile</Link> : undefined}
          />
        </Card>
      )}
    </>
  );
}
