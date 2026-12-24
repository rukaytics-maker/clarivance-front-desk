import type { Metadata } from "next";
import { TextLink } from "@/components/ui";
import { SignupForm } from "../forms";

export const metadata: Metadata = { title: "Create account" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-1 text-sm text-muted">Your first month is free. After that, you only pay in months the front desk books 3+ inspections.</p>
      <SignupForm next={next} />
      <p className="mt-6 text-center text-sm text-muted">Already have an account? <TextLink href="/login">Sign in</TextLink></p>
    </>
  );
}
