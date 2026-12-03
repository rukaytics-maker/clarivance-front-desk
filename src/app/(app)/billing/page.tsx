import type { Metadata } from "next";
import { Check } from "lucide-react";
import { Badge, Card, CardHeader, Notice, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { shortDate } from "@/lib/format";

export const metadata: Metadata = { title: "Billing & Subscription" };

export default async function BillingPage() {
  const ctx = await requirePermission("billing.manage");
  const supabase = await createClient();
  const [{ data: sub }, { data: plans }] = await Promise.all([
    supabase.from("subscriptions").select("plan_key, status, trial_ends_at, current_period_end").eq("organization_id", ctx.org.id).maybeSingle(),
    supabase.from("plans").select("key, name, description, features").eq("active", true).order("sort_order"),
  ]);

  return (
    <>
      <PageHeader title="Billing & Subscription" description="Your plan and trial. Online payment arrives with Stripe in milestone 6." />
      <Card className="mb-6">
        <CardHeader title="Current status" />
        <div className="flex flex-wrap items-center gap-3 p-5 text-sm">
          <Badge tone={sub?.status === "active" ? "success" : "brand"}>{sub?.status === "trialing" ? "Free trial" : sub?.status ?? "No subscription"}</Badge>
          {sub?.trial_ends_at && <span className="text-muted">Trial ends {shortDate(sub.trial_ends_at, ctx.org.timezone)}</span>}
          {sub?.plan_key && <span className="text-muted">Plan: {plans?.find((p) => p.key === sub.plan_key)?.name}</span>}
        </div>
      </Card>
      <Notice tone="info">Prices are set by Clarivance in Stripe and haven&apos;t been published yet, so none are shown here.</Notice>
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
