import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Database } from "lucide-react";
import { Card } from "@/components/ui";
import { Logo } from "@/components/logo";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Setup required" };

export default function SetupPage() {
  if (isSupabaseConfigured) redirect("/login");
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
        <ul className="mt-4 space-y-1.5 rounded-lg bg-canvas p-4 font-mono text-[13px]">
          <li>NEXT_PUBLIC_SUPABASE_URL</li>
          <li>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</li>
          <li>NEXT_PUBLIC_SITE_URL</li>
        </ul>
        <p className="mt-4 text-sm text-muted">Then run the database migration in <code>supabase/migrations</code>. The README has the full steps.</p>
      </Card>
    </main>
  );
}
