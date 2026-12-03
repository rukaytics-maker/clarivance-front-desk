import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, CardHeader, Field, Input, Select, Textarea, TextLink } from "@/components/ui";
import { can, getAppContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { updateCompanyAction, updateProfileAction } from "./actions";

export const metadata: Metadata = { title: "Settings" };

const TIMEZONES = ["America/Chicago", "America/New_York", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu", "America/Toronto", "Europe/London", "Africa/Lagos", "Australia/Sydney"];

export default async function SettingsPage() {
  const ctx = await getAppContext();
  const supabase = await createClient();
  const [{ data: org }, { data: me }] = await Promise.all([
    supabase.from("organizations").select("*").eq("id", ctx.org.id).single(),
    supabase.from("users").select("full_name, phone, email").eq("id", ctx.user.id).single(),
  ]);
  const editable = can(ctx, "org.manage");
  const tzs = TIMEZONES.includes(org?.timezone) ? TIMEZONES : [org?.timezone, ...TIMEZONES].filter(Boolean);

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted">Company details used across the platform, and your own profile.</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="Company profile" description={editable ? "Shown to your team and used by the AI front desk." : "Only the owner can edit these details."} />
          <ActionForm action={updateCompanyAction} className="p-5">
            <fieldset disabled={!editable} className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><Field id="name" label="Company name"><Input id="name" name="name" defaultValue={org?.name} required maxLength={120} /></Field></div>
              <Field id="phone" label="Phone"><Input id="phone" name="phone" type="tel" defaultValue={org?.phone ?? ""} maxLength={32} /></Field>
              <Field id="email" label="Email"><Input id="email" name="email" type="email" defaultValue={org?.email ?? ""} /></Field>
              <div className="sm:col-span-2"><Field id="website" label="Website"><Input id="website" name="website" type="url" placeholder="https://" defaultValue={org?.website ?? ""} /></Field></div>
              <div className="sm:col-span-2"><Field id="address_line" label="Street address"><Input id="address_line" name="address_line" defaultValue={org?.address_line ?? ""} /></Field></div>
              <Field id="city" label="City"><Input id="city" name="city" defaultValue={org?.city ?? ""} /></Field>
              <div className="grid grid-cols-2 gap-4">
                <Field id="state" label="State"><Input id="state" name="state" defaultValue={org?.state ?? ""} /></Field>
                <Field id="postal_code" label="ZIP"><Input id="postal_code" name="postal_code" defaultValue={org?.postal_code ?? ""} /></Field>
              </div>
              <Field id="timezone" label="Time zone">
                <Select id="timezone" name="timezone" defaultValue={org?.timezone}>{tzs.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}</Select>
              </Field>
              <Field id="currency" label="Currency">
                <Select id="currency" name="currency" defaultValue={org?.currency}>{["USD", "CAD", "GBP", "EUR", "NGN", "AUD"].map((c) => <option key={c}>{c}</option>)}</Select>
              </Field>
              <div className="sm:col-span-2"><Field id="service_area" label="Service area" hint="Cities or counties you cover. The AI front desk will use this."><Textarea id="service_area" name="service_area" rows={2} defaultValue={org?.service_area ?? ""} maxLength={500} /></Field></div>
              <Field id="brand_color" label="Brand colour" hint="Hex value, e.g. #5a45e0"><Input id="brand_color" name="brand_color" defaultValue={org?.brand_color ?? ""} maxLength={7} /></Field>
              <Field id="logo" label="Logo"><p className="pt-2 text-sm text-muted">Logo upload arrives with file storage in milestone 3.</p></Field>
            </fieldset>
            {editable && <div className="mt-5 flex justify-end"><SubmitButton pendingText="Saving…">Save company profile</SubmitButton></div>}
          </ActionForm>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Your profile" />
            <ActionForm action={updateProfileAction} className="space-y-4 p-5">
              <Field id="full_name" label="Full name"><Input id="full_name" name="full_name" defaultValue={me?.full_name ?? ""} required maxLength={120} /></Field>
              <Field id="my_phone" label="Mobile"><Input id="my_phone" name="phone" type="tel" defaultValue={me?.phone ?? ""} maxLength={32} /></Field>
              <Field id="my_email" label="Email"><Input id="my_email" value={me?.email ?? ""} disabled readOnly /></Field>
              <div className="flex justify-end"><SubmitButton pendingText="Saving…">Save profile</SubmitButton></div>
            </ActionForm>
          </Card>
          <Card className="p-5 text-sm">
            <p className="font-semibold">Password</p>
            <p className="mt-1 text-muted">To change your password, sign out and use <Link className="font-semibold text-brand-600" href="/forgot-password">Forgot password</Link>. A reset link goes to {me?.email}.</p>
            <p className="mt-4 font-semibold">More settings</p>
            <p className="mt-1 text-muted">AI behaviour, WhatsApp hours and message templates appear here as those modules go live. Team and roles are in <TextLink href="/team">Team Management</TextLink>.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
