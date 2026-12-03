import { AppShell } from "@/components/sidebar";
import { Topbar } from "@/components/topbar";
import { can, getAppContext } from "@/lib/auth";
import { NAV } from "@/lib/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getAppContext();
  const allowed = NAV.filter((i) => !i.permission || can(ctx, i.permission)).map((i) => i.href);
  return (
    <AppShell allowed={allowed} topbar={<Topbar ctx={ctx} />}>
      {children}
    </AppShell>
  );
}
