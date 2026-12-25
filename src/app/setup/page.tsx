import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Database } from "lucide-react";
import { Card } from "@/components/ui";
import { Logo } from "@/components/logo";
import { connection } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";

// Values baked in when the site was built (Next.js inlines NEXT_PUBLIC_*).
const BUILT: Record<string, string | undefined> = {
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
};

function check(name: string, value: string | undefined) {
  const v = (value ?? "").trim();
  if (!v) return "missing";
  if (name.endsWith("_URL") && !/^https:\/\/[^\s]+$/.test(v)) return "doesn't look like a https:// address";
  if (name.endsWith("PUBLISHABLE_KEY") && !/^(sb_publishable_|eyJ)[A-Za-z0-9._-]+$/.test(v)) return "doesn't look like a publishable key";
  if (v !== value) return "has extra spaces";
  return "ok";
}

export const metadata: Metadata = { title: "Setup required" };

export default async function SetupPage() {
  await connection();
  if (isSupabaseConfigured) redirect("/login");
  const names = Object.keys(BUILT);
  return (
    <main className="mx-auto max-w-xl px-5 py-16">
      <Logo />
      <Card className="mt-8 p-6">
        <div className="mb-3 grid h-10 w-10 place-items-center rounded-lg bg-brand-50 text-brand-600"><Database className="h-5 w-5" /></div>
        <h1 className="text-xl font-semibold">Connect a Supabase project to finish setup</h1>
        <p className="mt-2 text-sm text-muted">
          The platform stores companies, users and records in Supabase. Add these environment variables to your hosting
          provider (or <code>.env.local</code> for local development), then redeploy:
        </p>
        <table className="mt-4 w-full rounded-lg bg-canvas text-left text-[13px]">
          <thead className="text-xs text-muted"><tr><th className="p-2">Variable</th><th className="p-2">In the current build</th></tr></thead>
          <tbody className="font-mono">
            {names.map((n) => {
              const b = check(n, BUILT[n]);
              return (
                <tr key={n} className="border-t border-line">
                  <td className="p-2">{n}</td>
                  <td className={`p-2 ${b === "ok" ? "text-emerald-700" : "text-red-700"}`}>{b}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted">These values are read when the site is built, so after changing one in Netlify, start a new deploy. Values are never shown.</p>
        <p className="mt-4 text-sm text-muted">Then run the database migration in <code>supabase/migrations</code>. The README has the full steps.</p>
      </Card>
    </main>
  );
}
