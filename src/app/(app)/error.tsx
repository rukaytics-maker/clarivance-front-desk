"use client";
import { AlertTriangle } from "lucide-react";
import { Button, Card, EmptyState } from "@/components/ui";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card>
      <EmptyState
        icon={AlertTriangle}
        title="Something went wrong loading this page"
        description="Nothing was lost. Try again, and if it keeps happening, contact Clarivance support."
        action={<Button onClick={reset}>Try again</Button>}
      />
    </Card>
  );
}
