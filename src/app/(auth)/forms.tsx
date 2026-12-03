"use client";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, Input, Notice } from "@/components/ui";
import { forgotPasswordAction, signUpAction } from "./actions";

export function SignupForm({ next }: { next?: string }) {
  return (
    <ActionForm action={signUpAction} className="mt-6 space-y-4">
      {(state) =>
        state?.ok ? (
          <Notice tone="success">{state.message}</Notice>
        ) : (
          <>
            <input type="hidden" name="next" value={next ?? ""} />
            <Field id="fullName" label="Full name"><Input id="fullName" name="fullName" autoComplete="name" required maxLength={120} /></Field>
            <Field id="email" label="Work email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
            <Field id="password" label="Password" hint="At least 10 characters, with a letter and a number.">
              <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} />
            </Field>
            <SubmitButton className="w-full" size="lg" pendingText="Creating account…">Create account</SubmitButton>
          </>
        )
      }
    </ActionForm>
  );
}

export function ForgotPasswordForm() {
  return (
    <ActionForm action={forgotPasswordAction} className="mt-6 space-y-4">
      {(state) =>
        state?.ok ? (
          <Notice tone="success">{state.message}</Notice>
        ) : (
          <>
            <Field id="email" label="Email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
            <SubmitButton className="w-full" size="lg" pendingText="Sending…">Send reset link</SubmitButton>
          </>
        )
      }
    </ActionForm>
  );
}
