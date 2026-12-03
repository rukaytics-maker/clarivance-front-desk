import type { Metadata } from "next";
import { Badge, Card, CardHeader, Notice, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Automation" };

export default async function AutomationPage() {
  const ctx = await requirePermission("automation.manage");
  const supabase = await createClient();
  const { data: flows } = await supabase.from("automation_workflows").select("id, name, description, enabled").eq("organization_id", ctx.org.id).order("created_at");
  return (
    <>
      <PageHeader title="Automation" description="Workflows that react to enquiries, leads, estimates and projects." />
      <Notice tone="info">These workflows are set up for your company but can&apos;t run yet: the engine, switches and logs arrive in milestone 5. All are off, and nothing is sent to customers.</Notice>
      <Card className="mt-4">
        <CardHeader title={`Workflows (${flows?.length ?? 0})`} />
        <ul className="divide-y divide-line">
          {(flows ?? []).map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
              <div><p className="text-sm font-medium">{f.name}</p><p className="text-xs text-muted">{f.description}</p></div>
              <Badge>{f.enabled ? "On" : "Off"}</Badge>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
