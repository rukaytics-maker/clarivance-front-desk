import type { Metadata } from "next";
import { BarChart3 } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { requirePermission } from "@/lib/auth";

export const metadata: Metadata = { title: "Analytics & Reports" };

export default async function Page() {
  await requirePermission("analytics.read");
  return (
    <ComingSoon
      title="Analytics & Reports"
      description="Business performance calculated from your real records."
      icon={BarChart3}
      milestone={5}
      features={[
        "Revenue trend and monthly performance",
        "Lead funnel and conversion rate",
        "Estimate approval rate and average value",
        "Acquisition sources",
        "Date filters",
        "CSV and PDF export",
      ]}
    />
  );
}
