import type { Metadata } from "next";
import Link from "next/link";
import { Bot, ExternalLink, MessageSquare } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Card, CardHeader, EmptyState, Field, Input, Notice, PageHeader, Select, Textarea, buttonClass } from "@/components/ui";
import { can, requirePermission } from "@/lib/auth";
import { integrationConfig, siteUrl } from "@/lib/env";
import { dateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { addKnowledgeAction, deleteKnowledgeAction, updateFrontDeskAction } from "./actions";
import { CopyButton } from "./copy-button";

export const metadata: Metadata = { title: "AI Front Desk" };

const CATEGORIES = ["services", "pricing", "warranty", "insurance", "financing", "hours", "service_area", "process", "policy", "other"];

export default async function FrontDeskPage() {
  const ctx = await requirePermission("conversations.read");
  const supabase = await createClient();
  const [{ data: settings }, { data: conversations }, { data: knowledge }] = await Promise.all([
    supabase.from("front_desk_settings").select("*").eq("organization_id", ctx.org.id).maybeSingle(),
    supabase
      .from("conversations")
      .select("id, channel, status, handled_by, unread_count, last_message_at, customer:customers(full_name), lead:leads(status)")
      .eq("organization_id", ctx.org.id)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(50),
    supabase.from("knowledge_base").select("id, category, title, content").eq("organization_id", ctx.org.id).order("category"),
  ]);
  const editable = can(ctx, "integrations.manage");
  const canKnow = can(ctx, "knowledge.write");
  const ai = integrationConfig().openai;
  const chatUrl = settings ? `${siteUrl}/chat/${settings.widget_key}` : "";
  const embed = settings ? `<script src="${siteUrl}/widget.js" data-key="${settings.widget_key}" async></script>` : "";

  return (
    <>
      <PageHeader
        title="AI Front Desk"
        description="Your website chat answers visitors day or night, asks about the roof, and turns them into leads and inspection requests."
        actions={chatUrl ? <a href={chatUrl} target="_blank" rel="noopener" className={buttonClass("secondary")}><ExternalLink className="h-4 w-4" aria-hidden /> Open test chat</a> : null}
      />

      {!ai && (
        <div className="mb-6">
          <Notice tone="warning">
            AI answers are off because no OpenAI key is set on the server. The chat still works: it collects inspection requests, and
            visitors get a polite holding message until your team replies here. Add <code>OPENAI_API_KEY</code> in Netlify to switch AI answers on.
          </Notice>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Conversations" description="Newest first. Open one to read it or reply as a person." />
          {!conversations?.length ? (
            <EmptyState icon={MessageSquare} title="No chats yet" description="Add the chat to your website, or open the test chat, and conversations will appear here." />
          ) : (
            <ul className="divide-y divide-line">
              {conversations.map((c) => {
                const customer = (Array.isArray(c.customer) ? c.customer[0] : c.customer) as { full_name: string } | null;
                const lead = (Array.isArray(c.lead) ? c.lead[0] : c.lead) as { status: string } | null;
                return (
                  <li key={c.id}>
                    <Link href={`/front-desk/${c.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{customer?.full_name ?? "Website visitor"}</p>
                        <p className="text-xs text-muted">{c.last_message_at ? dateTime(c.last_message_at, ctx.org.timezone) : "No messages"}</p>
                      </div>
                      {lead && <Badge tone="brand">{lead.status.replace(/_/g, " ")}</Badge>}
                      <Badge tone={c.handled_by === "ai" ? "neutral" : "warning"}>{c.handled_by === "ai" ? "AI" : "Person"}</Badge>
                      {c.unread_count > 0 && <Badge tone="danger">{c.unread_count} new</Badge>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Add the chat to your website" description="Paste this just before </body> on every page. Works with WordPress, Wix, Squarespace and hand-made sites." />
            <div className="space-y-3 p-5">
              <pre className="overflow-x-auto rounded-lg bg-canvas p-3 text-xs">{embed}</pre>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={embed} label="Copy code" />
                <CopyButton text={chatUrl} label="Copy chat link" />
              </div>
              <p className="text-xs text-muted">No website access? Share the chat link in emails, texts, Google Business Profile or your Facebook page button.</p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Assistant settings" description={editable ? "What the assistant says and knows." : "Only an owner or manager can change these."} />
            <ActionForm action={updateFrontDeskAction} className="p-5">
              <fieldset disabled={!editable} className="space-y-4">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="widget_enabled" defaultChecked={settings?.widget_enabled} /> Chat is switched on</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="ai_enabled" defaultChecked={settings?.ai_enabled} /> AI answers automatically</label>
                <Field id="assistant_name" label="Assistant name"><Input id="assistant_name" name="assistant_name" defaultValue={settings?.assistant_name} maxLength={60} required /></Field>
                <Field id="greeting" label="First message"><Textarea id="greeting" name="greeting" rows={2} defaultValue={settings?.greeting} maxLength={500} required /></Field>
                <Field id="business_hours" label="Business hours" hint="e.g. Mon–Fri 8am–6pm, Sat 9am–1pm"><Input id="business_hours" name="business_hours" defaultValue={settings?.business_hours ?? ""} maxLength={500} /></Field>
                <Field id="services" label="Services you offer"><Textarea id="services" name="services" rows={2} defaultValue={settings?.services ?? ""} maxLength={2000} placeholder="Roof repair, replacement, storm damage, insurance claims help, gutters…" /></Field>
                <Field id="emergency_phone" label="Emergency phone" hint="Given out for active leaks and storm damage."><Input id="emergency_phone" name="emergency_phone" type="tel" defaultValue={settings?.emergency_phone ?? ""} maxLength={32} /></Field>
                <Field id="extra_instructions" label="Extra instructions for the assistant"><Textarea id="extra_instructions" name="extra_instructions" rows={2} defaultValue={settings?.extra_instructions ?? ""} maxLength={2000} placeholder="e.g. We offer free inspections and help with insurance claims. Never quote prices." /></Field>
              </fieldset>
              {editable && <div className="mt-5 flex justify-end"><SubmitButton pendingText="Saving…">Save settings</SubmitButton></div>}
            </ActionForm>
          </Card>

          <Card>
            <CardHeader title="Knowledge base" description="Facts the assistant may use: warranties, financing, insurance help. It won't make up anything that isn't here or in your settings." />
            <ul className="divide-y divide-line">
              {(knowledge ?? []).map((k) => (
                <li key={k.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{k.title} <Badge>{k.category.replace(/_/g, " ")}</Badge></p>
                    <p className="mt-0.5 line-clamp-2 text-muted">{k.content}</p>
                  </div>
                  {canKnow && (
                    <ActionForm action={deleteKnowledgeAction} inline>
                      <input type="hidden" name="id" value={k.id} />
                      <SubmitButton variant="ghost" size="sm">Remove</SubmitButton>
                    </ActionForm>
                  )}
                </li>
              ))}
            </ul>
            {canKnow && (
              <ActionForm action={addKnowledgeAction} resetOnSuccess className="space-y-3 border-t border-line p-5">
                <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
                  <Field id="kb_category" label="Topic"><Select id="kb_category" name="category" defaultValue="services">{CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, " ")}</option>)}</Select></Field>
                  <Field id="kb_title" label="Question or title"><Input id="kb_title" name="title" maxLength={200} required placeholder="Do you help with insurance claims?" /></Field>
                </div>
                <Field id="kb_content" label="Answer"><Textarea id="kb_content" name="content" rows={3} maxLength={8000} required /></Field>
                <div className="flex justify-end"><SubmitButton size="sm" pendingText="Adding…"><Bot className="h-4 w-4" aria-hidden /> Add to knowledge base</SubmitButton></div>
              </ActionForm>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
