"use client";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { buttonClass, Notice, type ButtonVariant } from "@/components/ui";
import { toast } from "@/components/toaster";

export type ActionResult = { ok: boolean; message: string; data?: Record<string, string> } | null;
type Action = (prev: ActionResult, formData: FormData) => Promise<ActionResult>;

/**
 * Wraps a server action: shows a loading button, an inline success or error
 * message and a toast. Render-prop children can show returned data.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  inline = false,
  showToast = true,
}: {
  action: Action;
  children: React.ReactNode | ((state: ActionResult) => React.ReactNode);
  className?: string;
  resetOnSuccess?: boolean;
  inline?: boolean;
  showToast?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state) return;
    if (showToast) toast(state.message, state.ok ? "success" : "error");
    if (state.ok && resetOnSuccess) formRef.current?.reset();
  }, [state, resetOnSuccess, showToast]);

  return (
    <form ref={formRef} action={formAction} className={className} noValidate={false}>
      {typeof children === "function" ? children(state) : children}
      {!inline && state && !state.ok && (
        <div className="mt-4">
          <Notice tone="error">{state.message}</Notice>
        </div>
      )}
    </form>
  );
}

export function SubmitButton({
  children,
  variant = "primary",
  size = "md",
  className,
  pendingText,
}: {
  children: React.ReactNode;
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  className?: string;
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={buttonClass(variant, size, className)}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {pending && pendingText ? pendingText : children}
    </button>
  );
}
