import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Notice, buttonClass } from "@/components/ui";
import { Logo } from "@/components/logo";
import { getSessionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { acceptInviteAction } from "./actions";
import Link from "next/link";

export const metadata: Metadata = { title: "Join your team" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valid = /^[0-9a-f]{64}$/.test(token);
  const supabase = await createClient();
  const { data } = valid ? await supabase.rpc("get_invitation", { p_token: token }) : { data: null };
  const invite = Array.isArray(data) ? data[0] : null;
  const user = await getSessionUser();
  const here = `/invite/${token}`;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-12">
      <Logo />
      <Card className="mt-8 p-6">
        {!invite || !invite.usable ? (
          <>
            <h1 className="text-xl font-semibold">This invitation can&apos;t be used</h1>
            <p className="mt-2 text-sm text-muted">
              {invite?.expired ? "It has expired." : "It may have been used, cancelled or replaced by a newer one."} Ask the person who invited you to send a new link.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-xl font-semibold">Join {invite.organization_name}</h1>
            <p className="mt-2 text-sm text-muted">
              You&apos;ve been invited as <b className="text-ink">{invite.role_name}</b>. The invitation is for <b className="text-ink">{invite.email}</b>.
            </p>
            {!user ? (
              <div className="mt-6 grid gap-2">
                <Link className={buttonClass("primary", "lg")} href={`/signup?next=${encodeURIComponent(here)}`}>Create an account</Link>
                <Link className={buttonClass("secondary", "lg")} href={`/login?next=${encodeURIComponent(here)}`}>I already have an account</Link>
              </div>
            ) : user.email?.toLowerCase() !== invite.email.toLowerCase() ? (
              <div className="mt-5"><Notice tone="warning">You&apos;re signed in as {user.email}. Sign in with {invite.email} to accept.</Notice></div>
            ) : (
              <ActionForm action={acceptInviteAction} className="mt-6">
                <input type="hidden" name="token" value={token} />
                <SubmitButton className="w-full" size="lg" pendingText="Joining…">Accept and join</SubmitButton>
              </ActionForm>
            )}
          </>
        )}
      </Card>
    </main>
  );
}
