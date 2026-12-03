import type { Metadata } from "next";
import { Users } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { requirePermission } from "@/lib/auth";

export const metadata: Metadata = { title: "Customers / CRM" };

export default async function Page() {
  await requirePermission("customers.read");
  return (
    <ComingSoon
      title="Customers / CRM"
      description="Every homeowner and business you work with, with full history."
      icon={Users}
      milestone={2}
      features={[
        "Customer profiles with property details",
        "Communication history across channels",
        "Assigned employee and notes",
        "Search and filters",
        "Lead source tracking",
        "Import and export",
      ]}
    />
  );
}
