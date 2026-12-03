import type { Metadata } from "next";
import { CheckCircle2, CircleDashed, CircleSlash } from "lucide-react";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { integrationConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Integrations" };

type Item = { name: string; purpose: string; configured: boolean; milestone: number; optional?: boolean; setup: string };

export default async function IntegrationsPage() {
  const ctx = await requirePermission("integrations.manage");
  const cfg = integrationConfig();
  const supabase = await createClient();
  const { data: wa } = await supabase.from("whatsapp_integrations").select("status").eq("organization_id", ctx.org.id).maybeSingle();

  const items: Item[] = [
    { name: "Supabase", purpose: "Database, sign-in, file storage and tenant isolation.", configured: cfg.supabase, milestone: 1, setup: "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, then run the migration." },
    { name: "OpenAI", purpose: "Powers the AI front desk.", configured: cfg.openai, milestone: 2, setup: "Platform key: OPENAI_API_KEY with a monthly spend limit." },
    { name: "Resend", purpose: "Invitations, password resets and proposal emails.", configured: cfg.resend, milestone: 3, setup: "RESEND_API_KEY plus a verified sending domain." },
    { name: "Google Calendar", purpose: "Optional two-way sync of appointments.", configured: cfg.googleCalendar, milestone: 3, optional: true, setup: "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET from Google Cloud." },
    { name: "WhatsApp Business (Meta)", purpose: "Optional: answer customers on WhatsApp through the official Cloud API.", configured: cfg.meta && wa?.status === "connected", milestone: 4, optional: true, setup: "Platform: META_APP_ID and META_APP_SECRET. Each company then connects its own number." },
    { name: "n8n", purpose: "Optional external workflows.", configured: cfg.n8n, milestone: 5, optional: true, setup: "N8N_WEBHOOK_URL and a shared secret." },
    { name: "Stripe", purpose: "Subscriptions and billing.", configured: cfg.stripe, milestone: 6, setup: "STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET." },
    { name: "Twilio", purpose: "Optional SMS, if you want it later.", configured: false, milestone: 7, optional: true, setup: "Only if SMS is needed." },
    { name: "Power BI", purpose: "Optional external reporting.", configured: false, milestone: 7, optional: true, setup: "Only if external BI is needed." },
  ];

  return (
    <>
      <PageHeader title="Integrations" description="What's connected, what each service is for, and what it needs. Keys are stored as server environment variables and never shown here." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((i) => {
          const live = i.configured && i.milestone <= 1;
          const status = live ? { tone: "success" as const, label: "Connected", Icon: CheckCircle2 }
            : i.configured ? { tone: "brand" as const, label: "Key added · module not built yet", Icon: CircleDashed }
            : { tone: "neutral" as const, label: i.milestone <= 1 ? "Not configured" : `Not connected · milestone ${i.milestone > 6 ? "later" : i.milestone}`, Icon: CircleSlash };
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
