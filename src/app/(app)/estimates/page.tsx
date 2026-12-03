import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { requirePermission } from "@/lib/auth";

export const metadata: Metadata = { title: "Estimates & Proposals" };

export default async function Page() {
  await requirePermission("estimates.read");
  return (
    <ComingSoon
      title="Estimates & Proposals"
      description="Build estimates from your own price list and send proposals once approved."
      icon={FileText}
      milestone={3}
      needs="Resend for email"
      features={[
        "Material, labour and extra line items",
        "Discounts, taxes and validity",
        "Approval by an owner or manager before sending",
        "PDF proposals",
        "Email delivery and approval tracking",
        "Full estimate history",
      ]}
    />
  );
}
