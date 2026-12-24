import type { Metadata } from "next";
import { Target } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { can, requirePermission } from "@/lib/auth";
import { shortDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { LEAD_STATUSES, nice } from "@/lib/crm";
import { createLeadAction, updateLeadStatusAction } from "./actions";

export const metadata: Metadata = { title: "Leads" };


export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const ctx = await requirePermission("leads.read");
  const { status } = await searchParams;
  const filter = LEAD_STATUSES.includes(status as (typeof LEAD_STATUSES)[number]) ? status : undefined;
  const supabase = await createClient();
  let q = supabase
    .from("leads")
    .select("id, status, service_type, urgency, source, summary, created_at, customer:customers(full_name, phone, email, address_line)")
    .eq("organization_id", ctx.org.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (filter) q = q.eq("status", filter);
  const [{ data: leads }, { data: counts }] = await Promise.all([
    q,
    supabase.from("leads").select("status").eq("organization_id", ctx.org.id).limit(5000),
  ]);
  const byStatus = new Map<string, number>();
  (counts ?? []).forEach((r) => byStatus.set(r.status, (byStatus.get(r.status) ?? 0) + 1));
  const writable = can(ctx, "leads.write");

  return (
    <>
      <PageHeader title="Leads" description="Every enquiry from first contact to won or lost. Website chat bookings arrive here automatically." />
      <nav className="mb-4 flex flex-wrap gap-2 text-sm" aria-label="Filter by stage">
        <a href="/leads" className={`rounded-full border px-3 py-1 ${!filter ? "border-brand-600 bg-brand-50 font-semibold text-brand-700" : "border-line bg-white"}`}>All ({counts?.length ?? 0})</a>
        {LEAD_STATUSES.map((s) => (
          <a key={s} href={`/leads?status=${s}`} className={`rounded-full border px-3 py-1 ${filter === s ? "border-brand-600 bg-brand-50 font-semibold text-brand-700" : "border-line bg-white"}`}>
            {nice(s)} ({byStatus.get(s) ?? 0})
          </a>
        ))}
      </nav>
      <div className="grid gap-6 xl:grid-cols-[1.8fr_1fr]">
        <Card>
          {!leads?.length ? (
            <EmptyState icon={Target} title="No leads here yet" description="Leads appear when someone books through your website chat, or when you add one." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted">
                  <tr><th className="px-5 py-2.5">Customer</th><th className="px-5 py-2.5">Need</th><th className="px-5 py-2.5">Source</th><th className="px-5 py-2.5">Added</th><th className="px-5 py-2.5">Stage</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {leads.map((l) => {
                    const c = (Array.isArray(l.customer) ? l.customer[0] : l.customer) as { full_name: string; phone: string | null; email: string | null; address_line: string | null } | null;
                    return (
                      <tr key={l.id} className="align-top">
                        <td className="px-5 py-3">
                          <p className="font-semibold">{c?.full_name}</p>
                          <p className="text-xs text-muted">{[c?.phone, c?.email].filter(Boolean).join(" · ")}</p>
                          {c?.address_line && <p className="text-xs text-muted">{c.address_line}</p>}
                          {l.summary && <p className="mt-1 max-w-sm whitespace-pre-wrap text-xs text-muted">{l.summary}</p>}
                        </td>
                        <td className="px-5 py-3">
                          {l.service_type ? nice(l.service_type) : "—"}
                          {(l.urgency === "high" || l.urgency === "emergency") && <div><Badge tone="danger">{l.urgency}</Badge></div>}
                        </td>
                        <td className="px-5 py-3 text-muted">{l.source ? nice(l.source) : "—"}</td>
                        <td className="px-5 py-3 text-muted">{shortDate(l.created_at, ctx.org.timezone)}</td>
                        <td className="px-5 py-3">
                          {writable ? (
                            <ActionForm action={updateLeadStatusAction} inline className="flex gap-2">
                              <input type="hidden" name="id" value={l.id} />
                              <Select name="status" defaultValue={l.status} aria-label="Stage" className="!py-1.5 text-sm">
                                {LEAD_STATUSES.map((s) => <option key={s} value={s}>{nice(s)}</option>)}
                              </Select>
                              <SubmitButton size="sm" variant="secondary">Save</SubmitButton>
                            </ActionForm>
                          ) : (
                            <Badge tone="brand">{nice(l.status)}</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {writable && can(ctx, "customers.write") && (
          <Card>
            <CardHeader title="Add a lead" description="For phone calls, referrals and walk-ins." />
            <ActionForm action={createLeadAction} resetOnSuccess className="space-y-3 p-5">
              <Field id="full_name" label="Name"><Input id="full_name" name="full_name" required maxLength={160} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="phone" label="Phone"><Input id="phone" name="phone" type="tel" maxLength={32} /></Field>
                <Field id="email" label="Email"><Input id="email" name="email" type="email" maxLength={254} /></Field>
              </div>
              <Field id="address_line" label="Property address"><Input id="address_line" name="address_line" maxLength={255} /></Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field id="service_type" label="Need"><Select id="service_type" name="service_type" defaultValue="inspection">{["inspection", "repair", "leak", "storm_damage", "replacement", "new_installation", "maintenance", "commercial", "general"].map((s) => <option key={s} value={s}>{nice(s)}</option>)}</Select></Field>
                <Field id="source" label="Source"><Select id="source" name="source" defaultValue="phone">{["phone", "referral", "google", "facebook", "door_knocking", "website_chat", "other"].map((s) => <option key={s} value={s}>{nice(s)}</option>)}</Select></Field>
                <Field id="urgency" label="Urgency"><Select id="urgency" name="urgency" defaultValue="normal">{["low", "normal", "high", "emergency"].map((s) => <option key={s} value={s}>{nice(s)}</option>)}</Select></Field>
              </div>
              <Field id="summary" label="Notes"><Textarea id="summary" name="summary" rows={3} maxLength={4000} placeholder="Damage, roof age, insurance claim…" /></Field>
              <div className="flex justify-end"><SubmitButton pendingText="Adding…">Add lead</SubmitButton></div>
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
