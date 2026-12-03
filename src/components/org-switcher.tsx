"use client";
import { Building2, ChevronDown } from "lucide-react";

export function OrgSwitcher({
  action,
  current,
  options,
}: {
  action: (fd: FormData) => Promise<void>;
  current: string;
  options: { id: string; name: string }[];
}) {
  const name = options.find((o) => o.id === current)?.name ?? "";
  if (options.length < 2) {
    return (
      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
        <Building2 className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
        <span className="truncate">{name}</span>
      </span>
    );
  }
  return (
    <form action={action} className="relative flex min-w-0 items-center">
      <Building2 className="pointer-events-none absolute left-2.5 h-4 w-4 text-brand-600" aria-hidden />
      <label htmlFor="org-switch" className="sr-only">Switch company</label>
      <select
        id="org-switch"
        name="organizationId"
        defaultValue={current}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="max-w-[55vw] appearance-none truncate rounded-lg border border-line bg-white py-1.5 pl-8 pr-8 text-sm font-semibold text-ink hover:bg-canvas sm:max-w-xs"
      >
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-muted" aria-hidden />
    </form>
  );
}
