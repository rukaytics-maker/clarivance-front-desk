import type { Metadata } from "next";
import { MessageCircle } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { requirePermission } from "@/lib/auth";

export const metadata: Metadata = { title: "WhatsApp Inbox" };

export default async function Page() {
  await requirePermission("conversations.read");
  return (
    <ComingSoon
      title="WhatsApp Inbox"
      description="Optional: answer customers on WhatsApp through the official Meta Cloud API."
      icon={MessageCircle}
      milestone={4}
      optional
      needs="a Meta developer app and a WhatsApp Business number (optional)"
      features={[
        "Connect your own WhatsApp Business number",
        "Shared inbox with search and unread counts",
        "AI replies, with human takeover at any time",
        "Photos, documents and voice notes",
        "Approved templates outside the 24-hour window",
        "Opt-out and messaging-window rules enforced",
      ]}
    />
  );
}
