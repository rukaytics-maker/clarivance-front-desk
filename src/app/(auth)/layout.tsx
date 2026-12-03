import { Bot, CalendarCheck2, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <aside className="relative hidden overflow-hidden bg-navy-900 p-10 text-white lg:flex lg:flex-col">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand-600/30 blur-3xl" aria-hidden />
        <div className="absolute -bottom-32 left-10 h-72 w-72 rounded-full bg-brand-400/20 blur-3xl" aria-hidden />
        <Logo light />
        <div className="relative mt-auto max-w-md">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">Every roofing enquiry answered, qualified and followed up.</h2>
          <ul className="mt-8 space-y-4 text-sm text-brand-100">
            <li className="flex gap-3"><Bot className="h-5 w-5 shrink-0 text-brand-300" />An AI front desk that only uses your approved answers and hands over when unsure.</li>
            <li className="flex gap-3"><CalendarCheck2 className="h-5 w-5 shrink-0 text-brand-300" />Leads, inspections and estimates in one place, with you approving every price.</li>
            <li className="flex gap-3"><ShieldCheck className="h-5 w-5 shrink-0 text-brand-300" />Each company&apos;s data is isolated at the database level.</li>
          </ul>
        </div>
        <p className="relative mt-10 text-xs text-brand-200">Clarivance AI Business Solutions</p>
      </aside>
      <main className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-sm animate-fade-in">
          <div className="mb-8 lg:hidden"><Logo /></div>
          {children}
        </div>
      </main>
    </div>
  );
}
