import type { Metadata } from "next";
import { Check } from "lucide-react";
import { Badge, Card, CardHeader, Notice, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { integrationConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { shortDate } from "@/lib/format";

export const metadata: Metadata = { title: "Billing & Subscription" };

type Usage = {
  in_free_month: boolean; free_month_ends: string; period_start: string; period_end: string;
  booked_this_period: number; threshold: number; chargeable_this_period: boolean;
  past_periods: { start: string; end: string; booked: number; chargeable: boolean }[];
};

export default async function BillingPage() {
  const ctx = await requirePermission("billing.manage");
  const supabase = await createClient();
  const [{ data: sub }, { data: plans }, { data: usageData }] = await Promise.all([
    supabase.from("subscriptions").select("plan_key, status, current_period_end").eq("organization_id", ctx.org.id).maybeSingle(),
    supabase.from("plans").select("key, name, description, features").eq("active", true).order("sort_order"),
    supabase.rpc("billing_usage", { p_org: ctx.org.id }),
  ]);
  const usage = usageData as Usage | null;
  const tz = ctx.org.timezone;
  const pct = usage ? Math.min(100, Math.round((usage.booked_this_period / usage.threshold) * 100)) : 0;

  return (
    <>
      <PageHeader title="Billing & Subscription" description="Your first month is free. After that you only pay for a month in which the front desk books 3 or more inspections." />

      {usage && (
        <Card className="mb-6">
          <CardHeader
            title={usage.in_free_month ? "Free month" : "This billing month"}
            description={`${shortDate(usage.period_start, tz)} to ${shortDate(usage.period_end, tz)}`}
            action={usage.in_free_month ? <Badge tone="success">Free until {shortDate(usage.free_month_ends, tz)}</Badge>
              : usage.chargeable_this_period ? <Badge tone="brand">Billable: 3+ inspections booked</Badge>
              : <Badge>Not billable so far</Badge>}
          />
          <div className="space-y-3 p-5 text-sm">
            <p><span className="text-2xl font-semibold">{usage.booked_this_period}</span> <span className="text-muted">inspection requests booked by the front desk (website chat, text and Messenger) this {usage.in_free_month ? "free month" : "month"}.</span></p>
            <div className="h-2 w-full max-w-md overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={usage.booked_this_period} aria-valuemin={0} aria-valuemax={usage.threshold} aria-label="Bookings toward the billing threshold">
              <div className="h-full bg-brand-600" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-muted">
              {usage.in_free_month
                ? "Nothing is charged during the free month, however many inspections are booked."
                : usage.chargeable_this_period
                  ? "This month has reached 3 booked inspections, so it is billable."
                  : `If fewer than ${usage.threshold} inspections are booked by ${shortDate(usage.period_end, tz)}, this month is free.`}
            </p>
            {usage.past_periods.length > 0 && (
              <div className="pt-2">
                <p className="font-semibold">Past months</p>
                <ul className="mt-1 divide-y divide-line">
                  {usage.past_periods.map((p) => (
                    <li key={p.start} className="flex justify-between py-1.5">
                      <span className="text-muted">{shortDate(p.start, tz)} to {shortDate(p.end, tz)}</span>
                      <span>{p.booked} booked · {p.chargeable ? <Badge tone="brand">Billable</Badge> : <Badge>Free</Badge>}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>
      )}

      {!integrationConfig().stripe && (
        <Notice tone="info">Card payments aren&apos;t switched on yet, so nobody is charged. Payment collection starts once Stripe is connected and prices are set.</Notice>
      )}
      {sub?.plan_key && <p className="mt-4 text-sm text-muted">Plan: {plans?.find((p) => p.key === sub.plan_key)?.name}</p>}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {(plans ?? []).map((p) => (
          <Card key={p.key} className="p-5">
            <h2 className="text-lg font-semibold">{p.name}</h2>
            <p className="mt-1 text-sm text-muted">{p.description}</p>
            <ul className="mt-4 space-y-2 text-sm">
              {(p.features as string[]).map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />{f}</li>)}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
