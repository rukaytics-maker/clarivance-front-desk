import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Card, CardHeader, Select, Textarea, cx } from "@/components/ui";
import { can, requirePermission } from "@/lib/auth";
import { dateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { setHandlerAction, staffReplyAction } from "../actions";
import { AutoRefresh } from "./auto-refresh";

export const metadata: Metadata = { title: "Conversation" };

const LABEL: Record<string, string> = { customer: "Customer", ai: "AI assistant", staff: "Team", system: "System" };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requirePermission("conversations.read");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: conv }, { data: messages }] = await Promise.all([
    supabase
      .from("conversations")
      .select("id, channel, status, handled_by, created_at, customer:customers(id, full_name, phone, email, address_line), lead:leads(id, status, service_type, urgency, summary)")
      .eq("id", id)
      .eq("organization_id", ctx.org.id)
      .maybeSingle(),
    supabase
      .from("messages")
      .select("id, direction, sender_type, body, created_at, sender:users(full_name)")
      .eq("conversation_id", id)
      .eq("organization_id", ctx.org.id)
      .order("created_at")
      .limit(500),
  ]);
  if (!conv) notFound();
  const customer = (Array.isArray(conv.customer) ? conv.customer[0] : conv.customer) as
    | { id: string; full_name: string; phone: string | null; email: string | null; address_line: string | null }
    | null;
  const lead = (Array.isArray(conv.lead) ? conv.lead[0] : conv.lead) as
    | { id: string; status: string; service_type: string | null; urgency: string; summary: string | null }
    | null;
  const writable = can(ctx, "conversations.write");
  if (writable && conv) await supabase.from("conversations").update({ unread_count: 0 }).eq("id", id);

  return (
    <>
      <AutoRefresh seconds={8} />
      <Link href="/front-desk" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-600"><ArrowLeft className="h-4 w-4" aria-hidden /> All conversations</Link>
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader
            title={customer?.full_name ?? "Website visitor"}
            description={`Website chat · started ${dateTime(conv.created_at, ctx.org.timezone)}`}
            action={<Badge tone={conv.handled_by === "ai" ? "neutral" : "warning"}>{conv.handled_by === "ai" ? "AI is answering" : "A person is answering"}</Badge>}
          />
          <div className="max-h-[60vh] space-y-3 overflow-y-auto bg-canvas p-5">
            {(messages ?? []).map((m) => {
              const sender = (Array.isArray(m.sender) ? m.sender[0] : m.sender) as { full_name: string | null } | null;
              const inbound = m.direction === "inbound";
              return (
                <div key={m.id} className={cx("flex", inbound ? "justify-start" : "justify-end")}>
                  <div className={cx("max-w-[85%] rounded-2xl px-3.5 py-2 text-sm",
                    m.direction === "internal" ? "border border-amber-200 bg-amber-50 text-amber-900"
                      : inbound ? "border border-line bg-white text-ink" : m.sender_type === "system" ? "bg-emerald-50 text-emerald-900" : "bg-brand-600 text-white")}>
                    <p className={cx("mb-0.5 text-[11px] font-semibold", inbound || m.direction === "internal" || m.sender_type === "system" ? "text-muted" : "text-white/80")}>
                      {m.direction === "internal" ? "Internal note" : LABEL[m.sender_type]}{sender?.full_name ? ` · ${sender.full_name}` : ""} · {dateTime(m.created_at, ctx.org.timezone)}
                    </p>
                    <p className="whitespace-pre-wrap">{m.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
          {writable && (
            <ActionForm action={staffReplyAction} resetOnSuccess className="space-y-3 border-t border-line p-5">
              <input type="hidden" name="id" value={conv.id} />
              <Textarea name="body" rows={3} maxLength={4000} required placeholder="Write a reply. The customer sees it in their chat window." aria-label="Reply" />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" name="internal" /> Internal note (customer won&apos;t see it)</label>
                <SubmitButton pendingText="Sending…">Send</SubmitButton>
              </div>
              <p className="text-xs text-muted">Replying hands the chat to a person, so the AI stops answering it. The customer sees replies while their chat window is open.</p>
            </ActionForm>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Customer" />
            <div className="space-y-1 p-5 text-sm">
              {customer ? (
                <>
                  <p className="font-semibold">{customer.full_name}</p>
                  {customer.phone && <p><a className="text-brand-600" href={`tel:${customer.phone}`}>{customer.phone}</a></p>}
                  {customer.email && <p><a className="text-brand-600" href={`mailto:${customer.email}`}>{customer.email}</a></p>}
                  {customer.address_line && <p className="text-muted">{customer.address_line}</p>}
                </>
              ) : (
                <p className="text-muted">Not identified yet. Details appear when the visitor books an inspection.</p>
              )}
              {lead && (
                <div className="mt-3 border-t border-line pt-3">
                  <p className="font-semibold">Lead <Badge tone="brand">{lead.status.replace(/_/g, " ")}</Badge> {lead.urgency === "high" || lead.urgency === "emergency" ? <Badge tone="danger">{lead.urgency}</Badge> : null}</p>
                  {lead.summary && <p className="mt-1 whitespace-pre-wrap text-muted">{lead.summary}</p>}
                  <Link className="mt-2 inline-block font-semibold text-brand-600" href="/leads">Open leads</Link>
                </div>
              )}
            </div>
          </Card>
          {writable && (
            <Card>
              <CardHeader title="Who answers" />
              <ActionForm action={setHandlerAction} className="space-y-3 p-5">
                <input type="hidden" name="id" value={conv.id} />
                <Select name="handled_by" defaultValue={conv.handled_by} aria-label="Who answers">
                  <option value="ai">AI answers new messages</option>
                  <option value="human">A person answers (AI stays quiet)</option>
                </Select>
                <Select name="status" defaultValue={conv.status} aria-label="Status">
                  <option value="open">Open</option>
                  <option value="pending">Waiting on customer</option>
                  <option value="closed">Closed</option>
                </Select>
                <div className="flex justify-end"><SubmitButton variant="secondary" size="sm">Update</SubmitButton></div>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
