"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, Input, Notice, Select, Button } from "@/components/ui";
import { inviteAction, changeRoleAction, setStatusAction, removeMemberAction, revokeInviteAction } from "./actions";

export type RoleOption = { key: string; name: string };

function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-3 flex gap-2">
      <Input readOnly value={link} aria-label="Invitation link" onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
      <Button type="button" variant="secondary" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

export function InviteForm({ roles }: { roles: RoleOption[] }) {
  return (
    <ActionForm action={inviteAction} resetOnSuccess className="space-y-4">
      {(state) => (
        <>
          <div className="grid gap-4 sm:grid-cols-[1fr_200px_auto] sm:items-end">
            <Field id="invite-email" label="Email address"><Input id="invite-email" name="email" type="email" required placeholder="name@company.com" /></Field>
            <Field id="invite-role" label="Role">
              <Select id="invite-role" name="role" defaultValue={roles.at(-1)?.key}>
                {roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
              </Select>
            </Field>
            <SubmitButton pendingText="Creating…">Create invitation</SubmitButton>
          </div>
          {state?.ok && state.data?.link && (
            <Notice tone="success">
              {state.message}
              <CopyLink link={state.data.link} />
              <span className="mt-2 block text-xs">The link works once, only for {state.data.email}, and expires in 7 days. Automatic invitation emails arrive with milestone 3.</span>
            </Notice>
          )}
        </>
      )}
    </ActionForm>
  );
}

export function RoleSelect({ id, current, roles }: { id: string; current: string; roles: RoleOption[] }) {
  return (
    <ActionForm action={changeRoleAction} inline className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <label className="sr-only" htmlFor={`role-${id}`}>Role</label>
      <Select id={`role-${id}`} name="role" defaultValue={current} className="h-9 py-1 text-sm" onChange={(e) => e.currentTarget.form?.requestSubmit()}>
        {roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
      </Select>
    </ActionForm>
  );
}

export function MemberActions({ id, status }: { id: string; status: string }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <ActionForm action={setStatusAction} inline>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="status" value={status === "active" ? "disabled" : "active"} />
        <SubmitButton variant="secondary" size="sm">{status === "active" ? "Pause access" : "Restore access"}</SubmitButton>
      </ActionForm>
      {confirming ? (
        <ActionForm action={removeMemberAction} inline className="flex gap-2">
          <input type="hidden" name="id" value={id} />
          <SubmitButton variant="danger" size="sm" pendingText="Removing…">Confirm remove</SubmitButton>
          <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(false)}>Cancel</Button>
        </ActionForm>
      ) : (
        <Button type="button" variant="danger" size="sm" onClick={() => setConfirming(true)}>Remove</Button>
      )}
    </div>
  );
}

export function RevokeInvite({ id }: { id: string }) {
  return (
    <ActionForm action={revokeInviteAction} inline>
      <input type="hidden" name="id" value={id} />
      <SubmitButton variant="ghost" size="sm">Cancel invitation</SubmitButton>
    </ActionForm>
  );
}
