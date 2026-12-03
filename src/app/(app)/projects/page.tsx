import type { Metadata } from "next";
import { HardHat } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { requirePermission } from "@/lib/auth";

export const metadata: Metadata = { title: "Projects" };

export default async function Page() {
  await requirePermission("projects.read");
  return (
    <ComingSoon
      title="Projects"
      description="Run jobs from approval to completion."
      icon={HardHat}
      milestone={5}
      features={[
        "Project records with team and dates",
        "Seven statuses from pending to completed",
        "Progress updates with photos",
        "Estimated vs actual cost",
        "Customer status updates",
        "Profitability per project",
      ]}
    />
  );
}
