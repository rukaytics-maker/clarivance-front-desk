import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Card, CardHeader, EmptyState, Input, PageHeader, Select } from "@/components/ui";
import { can, requirePermission } from "@/lib/auth";
import { dateTime, shortDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { scheduleAppointmentAction, setAppointmentStatusAction } from "./actions";

export const metadata: Metadata = { title: "Appointments" };

type Row = {
  id: string; kind: string; title: string | null; status: string; starts_at: string | null; location: string | null; notes: string | null; created_at: string;
  customer: { full_name: string; phone: string | null; email: string | null } | { full_name: string; phone: string | null; email: string | null }[] | null;
};

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

export default async function AppointmentsPage() {
  const ctx = await requirePermission("appointments.read");
  const supabase = await createClient();
  const select = "id, kind, title, status, starts_at, location, notes, created_at, customer:customers(full_name, phone, email)";
  const [{ data: requested }, { data: upcoming }] = await Promise.all([
    supabase.from("appointments").select(select).eq("organization_id", ctx.org.id).eq("status", "requested").order("created_at", { ascending: false }).limit(100),
    supabase.from("appointments").select(select).eq("organization_id", ctx.org.id).eq("status", "scheduled")
      .gte("starts_at", hoursAgo(12)).order("starts_at").limit(100),
  ]);
  const writable = can(ctx, "appointments.write");
  const person = (r: Row) => (Array.isArray(r.customer) ? r.customer[0] : r.customer);

  return (
    <>
      <PageHeader title="Appointments" description="Inspection requests from your website chat land here. A request is not confirmed until you schedule it and tell the customer." />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={`Requests to schedule (${requested?.length ?? 0})`} description="Call or text the customer, agree a time, then schedule it here." />
          {!requested?.length ? (
            <EmptyState icon={CalendarDays} title="No open requests" description="New inspection requests from the chat will appear here." />
          ) : (
            <ul className="divide-y divide-line">
              {(requested as Row[]).map((r) => {
                const c = person(r);
                return (
                  <li key={r.id} className="space-y-2 px-5 py-4 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{c?.full_name ?? r.title}</p>
                      <Badge tone="warning">Requested {shortDate(r.created_at, ctx.org.timezone)}</Badge>
                    </div>
                    <p className="text-muted">{[c?.phone, c?.email].filter(Boolean).join(" · ")}</p>
                    {r.location && <p className="text-muted">{r.location}</p>}
                    {r.notes && <p className="whitespace-pre-wrap text-muted">{r.notes}</p>}
                    {writable && (
                      <div className="flex flex-wrap items-end gap-2 pt-1">
                        <ActionForm action={scheduleAppointmentAction} inline className="flex flex-wrap items-end gap-2">
                          <input type="hidden" name="id" value={r.id} />
                          <Input type="datetime-local" name="starts_at" required aria-label="Date and time" className="!w-auto !py-1.5" />
                          <Select name="duration" defaultValue="60" aria-label="Length" className="!w-auto !py-1.5">
                            <option value="30">30 min</option><option value="60">1 hour</option><option value="90">1.5 hours</option><option value="120">2 hours</option>
                          </Select>
                          <SubmitButton size="sm">Schedule</SubmitButton>
                        </ActionForm>
                        <ActionForm action={setAppointmentStatusAction} inline>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="status" value="cancelled" />
                          <SubmitButton size="sm" variant="ghost">Cancel request</SubmitButton>
                        </ActionForm>
                      </div>
                    )}
                    <p className="text-xs text-muted">Times are in {ctx.org.timezone.replace(/_/g, " ")}.</p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Upcoming" />
          {!upcoming?.length ? (
            <EmptyState icon={CalendarDays} title="Nothing scheduled" description="Scheduled inspections appear here in date order." />
          ) : (
            <ul className="divide-y divide-line">
              {(upcoming as Row[]).map((r) => {
                const c = person(r);
                return (
                  <li key={r.id} className="space-y-1 px-5 py-4 text-sm">
                    <p className="font-semibold">{r.starts_at ? dateTime(r.starts_at, ctx.org.timezone) : ""} · {c?.full_name ?? r.title}</p>
                    <p className="text-muted">{[c?.phone, r.location].filter(Boolean).join(" · ")}</p>
                    {writable && (
                      <ActionForm action={setAppointmentStatusAction} inline className="flex gap-2 pt-1">
                        <input type="hidden" name="id" value={r.id} />
                        <Select name="status" defaultValue="completed" aria-label="Outcome" className="!w-auto !py-1.5">
                          <option value="completed">Completed</option><option value="no_show">No show</option><option value="cancelled">Cancelled</option>
                        </Select>
                        <SubmitButton size="sm" variant="secondary">Save</SubmitButton>
                      </ActionForm>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
