import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, Input } from "@/components/ui";
import { resetPasswordAction } from "../actions";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
      <p className="mt-1 text-sm text-muted">At least 10 characters, with a letter and a number.</p>
      <ActionForm action={resetPasswordAction} className="mt-6 space-y-4">
        <Field id="password" label="New password"><Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} /></Field>
        <Field id="confirm" label="Confirm new password"><Input id="confirm" name="confirm" type="password" autoComplete="new-password" required /></Field>
        <SubmitButton className="w-full" size="lg" pendingText="Saving…">Update password</SubmitButton>
      </ActionForm>
    </>
  );
}
