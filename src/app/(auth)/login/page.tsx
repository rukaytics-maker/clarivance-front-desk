import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, Input, Notice, TextLink } from "@/components/ui";
import { signInAction } from "../actions";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-1 text-sm text-muted">Welcome back. Sign in to your company workspace.</p>
      {error === "link" && <div className="mt-5"><Notice tone="error">That link is invalid or has expired. Request a new one.</Notice></div>}
      <ActionForm action={signInAction} className="mt-6 space-y-4">
        <input type="hidden" name="next" value={next ?? ""} />
        <Field id="email" label="Email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
        <Field id="password" label="Password"><Input id="password" name="password" type="password" autoComplete="current-password" required /></Field>
        <div className="flex justify-end text-sm"><TextLink href="/forgot-password">Forgot password?</TextLink></div>
        <SubmitButton className="w-full" size="lg" pendingText="Signing in…">Sign in</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-center text-sm text-muted">New to Clarivance? <TextLink href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`}>Create an account</TextLink></p>
    </>
  );
}
