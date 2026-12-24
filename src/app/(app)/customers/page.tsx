import type { Metadata } from "next";
import { Users } from "lucide-react";
import { Badge, Card, EmptyState, Input, PageHeader, buttonClass } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { nice } from "@/lib/crm";
import { shortDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requirePermission("customers.read");
  const { q } = await searchParams;
  const term = (q ?? "").trim().slice(0, 80).replace(/[%,()]/g, " ");
  const supabase = await createClient();
  let query = supabase
    .from("customers")
    .select("id, full_name, phone, email, address_line, city, category, source, created_at, leads(status)")
    .eq("organization_id", ctx.org.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (term) query = query.or(`full_name.ilike.%${term}%,phone.ilike.%${term}%,email.ilike.%${term}%,address_line.ilike.%${term}%`);
  const { data: customers } = await query;

  return (
    <>
      <PageHeader title="Customers" description="Everyone who has contacted you, with their latest lead. Website chat bookings are added automatically; add others from Leads." />
      <form className="mb-4 flex max-w-md gap-2" role="search">
        <Input name="q" defaultValue={term} placeholder="Search name, phone, email or address" aria-label="Search customers" />
        <button className={buttonClass("secondary")} type="submit">Search</button>
      </form>
      <Card>
        {!customers?.length ? (
          <EmptyState icon={Users} title={term ? "No matches" : "No customers yet"} description={term ? "Try a different search." : "Customers appear when someone books through your website chat, or when you add a lead."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted">
                <tr><th className="px-5 py-2.5">Name</th><th className="px-5 py-2.5">Contact</th><th className="px-5 py-2.5">Address</th><th className="px-5 py-2.5">Source</th><th className="px-5 py-2.5">Latest lead</th><th className="px-5 py-2.5">Added</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {customers.map((c) => {
                  const leads = (c.leads ?? []) as { status: string }[];
                  return (
                    <tr key={c.id}>
                      <td className="px-5 py-3 font-semibold">{c.full_name}</td>
                      <td className="px-5 py-3 text-muted">
                        {c.phone && <a className="block text-brand-600" href={`tel:${c.phone}`}>{c.phone}</a>}
                        {c.email && <a className="block text-brand-600" href={`mailto:${c.email}`}>{c.email}</a>}
                      </td>
                      <td className="px-5 py-3 text-muted">{[c.address_line, c.city].filter(Boolean).join(", ") || "—"}</td>
                      <td className="px-5 py-3 text-muted">{c.source ? nice(c.source) : "—"}</td>
                      <td className="px-5 py-3">{leads.length ? <Badge tone="brand">{nice(leads[leads.length - 1].status)}</Badge> : "—"}</td>
                      <td className="px-5 py-3 text-muted">{shortDate(c.created_at, ctx.org.timezone)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
