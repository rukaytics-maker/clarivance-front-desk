import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Field, Input } from "@/components/ui";
import { Logo } from "@/components/logo";
import { getSessionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createCompanyAction } from "./actions";

export const metadata: Metadata = { title: "Set up your company" };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { new: addAnother } = await searchParams;
  const supabase = await createClient();
  const { count } = await supabase.from("memberships").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "active");
  if ((count ?? 0) > 0 && !addAnother) redirect("/dashboard");

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-12">
      <Logo />
      <Card className="mt-8 p-6 animate-slide-up">
        <h1 className="text-xl font-semibold tracking-tight">Set up your roofing company</h1>
        <p className="mt-1 text-sm text-muted">This creates your private workspace. You&apos;ll be its owner and can invite your team next.</p>
        <ActionForm action={createCompanyAction} className="mt-6 space-y-4">
          <Field id="name" label="Company name"><Input id="name" name="name" placeholder="e.g. Lone Star Roofing" required maxLength={120} autoFocus /></Field>
          <SubmitButton className="w-full" size="lg" pendingText="Creating workspace…">Create workspace</SubmitButton>
        </ActionForm>
        <p className="mt-4 text-xs text-muted">Joining an existing company? Ask its owner to invite you; the invitation link brings you straight in.</p>
      </Card>
    </main>
  );
}
