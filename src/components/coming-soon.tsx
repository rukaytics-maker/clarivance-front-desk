import { Clock3, type LucideIcon } from "lucide-react";
import { Badge, Card, PageHeader } from "@/components/ui";

/** Honest placeholder for a module that is not built yet. Never shows fake data. */
export function ComingSoon({
  title,
  description,
  icon: Icon,
  milestone,
  features,
  needs,
  optional,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  milestone: number;
  features: string[];
  needs?: string;
  optional?: boolean;
}) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-6 p-6 sm:flex-row sm:p-8">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
            <Icon className="h-6 w-6" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="brand"><Clock3 className="h-3 w-3" aria-hidden />Not built yet · milestone {milestone}</Badge>
              {optional && <Badge>Optional add-on</Badge>}
            </div>
            <p className="mt-3 text-sm text-muted">
              This module isn&apos;t working yet, so there&apos;s nothing to show here. It&apos;s planned with these features:
            </p>
            <ul className="mt-4 grid gap-2 text-sm text-ink sm:grid-cols-2">
              {features.map((f) => (
                <li key={f} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden />{f}</li>
              ))}
            </ul>
            {needs && <p className="mt-5 text-xs text-muted">Needs: {needs}</p>}
          </div>
        </div>
      </Card>
    </>
  );
}
