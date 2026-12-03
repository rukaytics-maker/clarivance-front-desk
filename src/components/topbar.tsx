import { Bell, LogOut, Plus } from "lucide-react";
import Link from "next/link";
import type { AppContext } from "@/lib/auth";
import { Badge } from "@/components/ui";
import { switchOrganizationAction } from "@/app/(app)/actions";
import { OrgSwitcher } from "@/components/org-switcher";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?";
}

function trialDaysLeft(iso: string | null) {
  if (!iso) return null;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}

export function Topbar({ ctx }: { ctx: AppContext }) {
  const display = ctx.user.fullName || ctx.user.email;
  const days = ctx.org.status === "trial" ? trialDaysLeft(ctx.org.trial_ends_at) : null;
  return (
    <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <OrgSwitcher
          action={switchOrganizationAction}
          current={ctx.org.id}
          options={ctx.memberships.map((m) => ({ id: m.organization.id, name: m.organization.name }))}
        />
        {ctx.org.status === "suspended" && <Badge tone="danger">Suspended: read-only</Badge>}
        {days !== null && <Badge tone="brand" className="hidden sm:inline-flex">Trial · {days} days left</Badge>}
        {ctx.user.isSuperAdmin && <Badge tone="warning" className="hidden md:inline-flex">Super admin</Badge>}
      </div>
      <div className="flex items-center gap-1 sm:gap-2">
        <Link href="/onboarding?new=1" className="hidden rounded-lg p-2 text-muted hover:bg-canvas hover:text-ink md:block" title="Add another company" aria-label="Add another company">
          <Plus className="h-[18px] w-[18px]" />
        </Link>
        <span className="rounded-lg p-2 text-muted" title="Notifications arrive with milestone 2" aria-label="Notifications (none yet)">
          <Bell className="h-[18px] w-[18px]" />
        </span>
        <div className="flex items-center gap-2 pl-1">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700" aria-hidden>{initials(display)}</span>
          <div className="hidden leading-tight md:block">
            <p className="max-w-40 truncate text-sm font-medium text-ink">{display}</p>
            <p className="text-xs text-muted">{ctx.role.name}</p>
          </div>
        </div>
        <form action="/auth/sign-out" method="post">
          <button type="submit" className="rounded-lg p-2 text-muted hover:bg-canvas hover:text-ink" title="Sign out" aria-label="Sign out">
            <LogOut className="h-[18px] w-[18px]" />
          </button>
        </form>
      </div>
    </div>
  );
}
