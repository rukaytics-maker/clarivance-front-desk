"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronsLeft, ChevronsRight, Menu, X } from "lucide-react";
import { CURRENT_MILESTONE, NAV } from "@/lib/nav";
import { Logo } from "@/components/logo";
import { cx } from "@/components/ui";

export function AppShell({
  allowed,
  topbar,
  children,
}: {
  allowed: string[];
  topbar: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setCollapsed(localStorage.getItem("cv-sidebar") === "collapsed");
  }, []);
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("cv-sidebar", c ? "expanded" : "collapsed");
      return !c;
    });
  };

  const items = NAV.filter((i) => allowed.includes(i.href));

  const nav = (isCollapsed: boolean) => (
    <nav aria-label="Main" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(item.href + "/");
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            title={isCollapsed ? item.label : undefined}
            aria-current={active ? "page" : undefined}
            className={cx(
              "group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
              active ? "bg-white/10 text-white" : "text-brand-100/80 hover:bg-white/5 hover:text-white",
              isCollapsed && "justify-center px-0",
            )}
          >
            <Icon className={cx("h-[18px] w-[18px] shrink-0", active ? "text-brand-300" : "text-brand-200/70 group-hover:text-brand-200")} aria-hidden />
            {!isCollapsed && (
              <>
                <span className="flex-1 truncate">{item.label}</span>
                {(item.milestone > CURRENT_MILESTONE || item.optional) && (
                  <span className="rounded-full bg-white/10 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-brand-200">
                    {item.optional ? "Optional" : "Soon"}
                  </span>
                )}
              </>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop sidebar */}
      <aside
        className={cx(
          "sticky top-0 hidden h-screen shrink-0 flex-col bg-navy-900 transition-[width] duration-200 lg:flex",
          collapsed ? "w-[72px]" : "w-64",
        )}
      >
        <div className={cx("flex h-16 items-center border-b border-white/10", collapsed ? "justify-center" : "px-5")}>
          <Link href="/dashboard" aria-label="Clarivance home"><Logo light compact={collapsed} /></Link>
        </div>
        {nav(collapsed)}
        <button
          type="button"
          onClick={toggle}
          className="m-3 flex items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-medium text-brand-200 hover:bg-white/5 hover:text-white"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" />Collapse</>}
        </button>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-navy-950/60 animate-fade-in" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col bg-navy-900 shadow-xl animate-slide-up">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
              <Logo light />
              <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close menu" className="rounded-md p-1.5 text-brand-100 hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav(false)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
          <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open menu" className="-ml-1 rounded-md p-2 text-muted hover:bg-canvas lg:hidden">
            <Menu className="h-5 w-5" />
          </button>
          {topbar}
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
