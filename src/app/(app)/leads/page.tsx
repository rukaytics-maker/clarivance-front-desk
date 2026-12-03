import type { Metadata } from "next";
import { Target } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { requirePermission } from "@/lib/auth";

export const metadata: Metadata = { title: "Leads" };

export default async function Page() {
  await requirePermission("leads.read");
  return (
    <ComingSoon
      title="Leads"
      description="Track every enquiry from first contact to won or lost."
      icon={Target}
      milestone={2}
      features={[
        "Kanban board with drag and drop",
        "Ten pipeline stages, New to Won or Lost",
        "Assignment and follow-up reminders",
        "Filters and search",
        "Lead scoring",
        "Lost-reason tracking",
      ]}
    />
  );
}
