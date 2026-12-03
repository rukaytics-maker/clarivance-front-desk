import type { Metadata } from "next";
import { ClipboardCheck } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { requirePermission } from "@/lib/auth";

export const metadata: Metadata = { title: "Inspections" };

export default async function Page() {
  await requirePermission("inspections.read");
  return (
    <ComingSoon
      title="Inspections"
      description="Plan, assign and complete roof inspections."
      icon={ClipboardCheck}
      milestone={3}
      features={[
        "Inspection calendar",
        "Assigned inspector",
        "Notes and photo attachments",
        "Status from requested to completed",
        "Rescheduling and cancellation",
        "Linked to the lead and customer",
      ]}
    />
  );
}
