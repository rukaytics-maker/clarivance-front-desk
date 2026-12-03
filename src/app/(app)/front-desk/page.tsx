import type { Metadata } from "next";
import { Bot } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { requirePermission } from "@/lib/auth";

export const metadata: Metadata = { title: "AI Front Desk" };

export default async function Page() {
  await requirePermission("conversations.read");
  return (
    <ComingSoon
      title="AI Front Desk"
      description="Your AI receptionist for website chat, trained only on your approved answers."
      icon={Bot}
      milestone={2}
      needs="an OpenAI API key"
      features={[
        "Answers from your approved knowledge base only",
        "Asks qualifying questions and collects details",
        "Creates customers and leads automatically",
        "Hands over to staff when unsure",
        "Embeddable chat widget for your website",
        "Conversation summaries for the owner",
      ]}
    />
  );
}
