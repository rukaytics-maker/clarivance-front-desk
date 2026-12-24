import type { Metadata } from "next";
import { CheckCircle2, CircleDashed, CircleSlash } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Card, CardHeader, Field, Input, Notice, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { integrationConfig, siteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { connectMessengerAction, connectSmsAction, toggleChannelAction } from "./actions";

export const metadata: Metadata = { title: "Integrations" };

type Item = { name: string; purpose: string; configured: boolean; live: boolean; optional?: boolean; setup: string };
type ChannelRow = { id: string; channel: string; external_id: string; display_name: string | null; enabled: boolean; status: string; last_error: string | null; last_inbound_at: string | null };

function ChannelStatus({ row }: { row?: ChannelRow }) {
  if (!row) return <Badge><CircleSlash className="h-3 w-3" />Not connected</Badge>;
  if (!row.enabled) return <Badge>Switched off</Badge>;
  if (row.status === "error") return <Badge tone="danger">Problem: {row.last_error ?? "delivery failed"}</Badge>;
  if (row.status === "connected") return <Badge tone="success"><CheckCircle2 className="h-3 w-3" />Working</Badge>;
  return <Badge tone="warning"><CircleDashed className="h-3 w-3" />Saved · waiting for the first message</Badge>;
}

function Toggle({ row }: { row: ChannelRow }) {
  return (
    <ActionForm action={toggleChannelAction} inline>
      <input type="hidden" name="id" value={row.id} />
      <input type="hidden" name="enabled" value={row.enabled ? "false" : "true"} />
      <SubmitButton size="sm" variant="ghost">{row.enabled ? "Switch off" : "Switch on"}</SubmitButton>
    </ActionForm>
  );
}

export default async function IntegrationsPage() {
  const ctx = await requirePermission("integrations.manage");
  const cfg = integrationConfig();
  const supabase = await createClient();
  const { data: channels } = await supabase.from("channel_integrations").select("id, channel, external_id, display_name, enabled, status, last_error, last_inbound_at").eq("organization_id", ctx.org.id);
  const sms = (channels as ChannelRow[] | null)?.find((c) => c.channel === "sms");
  const messenger = (channels as ChannelRow[] | null)?.find((c) => c.channel === "messenger");

  const items: Item[] = [
    { name: "Supabase", purpose: "Database, sign-in and tenant isolation.", configured: cfg.supabase, live: cfg.supabase, setup: "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. SUPABASE_SECRET_KEY is also needed for text messages and Messenger." },
    { name: "OpenAI", purpose: "Writes the AI front desk's answers on every channel.", configured: cfg.openai, live: cfg.openai, setup: "OPENAI_API_KEY (set a monthly spend limit). Optional OPENAI_MODEL." },
    { name: "Resend", purpose: "Invitations, password resets and proposal emails.", configured: cfg.resend, live: false, setup: "RESEND_API_KEY plus a verified sending domain." },
    { name: "Stripe", purpose: "Collects payment after the free month.", configured: cfg.stripe, live: false, setup: "STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET." },
    { name: "WhatsApp Business (Meta)", purpose: "Optional: answer customers on WhatsApp.", configured: cfg.meta, live: false, optional: true, setup: "Comes after Messenger, using the same Meta app." },
    { name: "Google Calendar", purpose: "Optional two-way sync of appointments.", configured: cfg.googleCalendar, live: false, optional: true, setup: "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET." },
  ];

  return (
    <>
      <PageHeader title="Integrations" description="Connect the places customers reach you. Keys live in the server's environment and are never shown here." />

      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Text messages (SMS)" description="Customers text your business number; the AI replies in seconds and books inspections." action={<ChannelStatus row={sms} />} />
          <div className="space-y-4 p-5 text-sm">
            {!cfg.twilio && <Notice tone="warning">Texting needs a Twilio account on the server (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, SUPABASE_SECRET_KEY). Until then nothing is sent or received.</Notice>}
            <ActionForm action={connectSmsAction} className="flex flex-wrap items-end gap-2">
              <div className="min-w-56 flex-1"><Field id="number" label="Your Twilio number"><Input id="number" name="number" type="tel" placeholder="+15125550100" defaultValue={sms?.external_id ?? ""} required /></Field></div>
              <SubmitButton>{sms ? "Update" : "Save number"}</SubmitButton>
            </ActionForm>
            <p className="text-muted">In Twilio → Phone Numbers → your number → Messaging, set <b>A message comes in</b> to Webhook, HTTP POST:</p>
            <pre className="overflow-x-auto rounded-lg bg-canvas p-3 text-xs">{siteUrl}/api/channels/sms</pre>
            <p className="text-xs text-muted">US numbers need A2P 10DLC registration in Twilio before carriers deliver business texts.</p>
            {sms && <Toggle row={sms} />}
          </div>
        </Card>

        <Card>
          <CardHeader title="Facebook Messenger" description="Messages to your Facebook Page get an instant answer and can book an inspection." action={<ChannelStatus row={messenger} />} />
          <div className="space-y-4 p-5 text-sm">
            {!cfg.messenger && <Notice tone="warning">Messenger needs a Meta app on the server (META_APP_SECRET, META_VERIFY_TOKEN, CHANNEL_ENCRYPTION_KEY, SUPABASE_SECRET_KEY). Until then nothing is sent or received.</Notice>}
            <ActionForm action={connectMessengerAction} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
              <Field id="page_id" label="Facebook Page ID"><Input id="page_id" name="page_id" inputMode="numeric" defaultValue={messenger?.external_id ?? ""} required /></Field>
              <Field id="page_name" label="Page name (optional)"><Input id="page_name" name="page_name" defaultValue={messenger?.display_name ?? ""} maxLength={120} /></Field>
              <div className="sm:col-span-2"><Field id="token" label="Page access token" hint="Stored encrypted. It's never shown again."><Input id="token" name="token" type="password" autoComplete="off" required /></Field></div>
              <div className="sm:col-span-2 flex justify-end"><SubmitButton>{messenger ? "Replace token" : "Connect Page"}</SubmitButton></div>
            </ActionForm>
            <p className="text-muted">In the Meta app → Messenger → Webhooks, use this callback URL with your verify token, and subscribe the Page to <b>messages</b>:</p>
            <pre className="overflow-x-auto rounded-lg bg-canvas p-3 text-xs">{siteUrl}/api/channels/messenger</pre>
            <p className="text-xs text-muted">Until Meta approves the app (App Review for pages_messaging), only people with a role on the app get replies.</p>
            {messenger && <Toggle row={messenger} />}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((i) => {
          const status = i.live ? { tone: "success" as const, label: "Connected", Icon: CheckCircle2 }
            : i.configured ? { tone: "brand" as const, label: "Key added · not used yet", Icon: CircleDashed }
            : { tone: "neutral" as const, label: "Not configured", Icon: CircleSlash };
          return (
            <Card key={i.name} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold">{i.name}</h2>
                {i.optional && <Badge>Optional</Badge>}
              </div>
              <p className="mt-1 flex-1 text-sm text-muted">{i.purpose}</p>
              <p className="mt-3 text-xs text-muted">{i.setup}</p>
              <div className="mt-4"><Badge tone={status.tone}><status.Icon className="h-3 w-3" />{status.label}</Badge></div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
