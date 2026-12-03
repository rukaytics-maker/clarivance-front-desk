import type { Metadata } from "next";
import { TextLink } from "@/components/ui";
import { ForgotPasswordForm } from "../forms";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
      <p className="mt-1 text-sm text-muted">We&apos;ll email you a link to choose a new password.</p>
      <ForgotPasswordForm />
      <p className="mt-6 text-center text-sm text-muted"><TextLink href="/login">Back to sign in</TextLink></p>
    </>
  );
}
