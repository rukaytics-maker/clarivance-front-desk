# Clarivance Roofing Platform

Multi-tenant SaaS for roofing companies: AI front desk, CRM, scheduling, estimates and projects.
Built by Clarivance AI Business Solutions. This is a new app; the sales demo at
clarivance-roofing-demo.netlify.app is separate and unchanged.

**Status: milestone 1 of 6 (foundation).** See `docs/TEST-REPORT.md` for what works today.

## Stack

- Next.js 16 (App Router, TypeScript), Tailwind CSS 4, Inter (self-hosted)
- Supabase: Postgres with Row Level Security, Auth, Storage
- Server Actions and Route Handlers for all writes; no secrets in the browser

## Set up

1. **Create a Supabase project** (supabase.com). In *Project Settings → API keys* copy the project URL and the publishable key.
2. **Run the migration.** Either install the Supabase CLI and run `supabase link` then `supabase db push`, or open
   *SQL Editor* in the dashboard and run `supabase/migrations/20261203120000_foundation.sql` once.
3. **Configure Auth** in the Supabase dashboard:
   - *Authentication → URL Configuration*: Site URL = your app URL; add `https://YOUR-APP/auth/confirm` to Redirect URLs.
   - *Authentication → Email Templates*: in "Confirm signup" and "Reset password", change the link to
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type={{ .Type }}&next={{ .RedirectTo }}`
     (the default link also works through the `code` fallback).
   - For production, set up custom SMTP (for example Resend) so emails don't hit Supabase's low default limits.
4. **Environment variables:** copy `.env.example` to `.env.local` (local) or add them in Netlify/Vercel.
5. `npm install` then `npm run dev` and open http://localhost:3000. Sign up, create your company, invite your team.

### Make yourself a Clarivance super admin

Run once in the SQL Editor (super admins can see every company; every change is audit-logged):

```sql
update public.users set is_super_admin = true where email = 'you@clarivance.example';
```

## Deploy (Netlify)

1. Push this folder to a private GitHub repository.
2. In Netlify: *Add new site → Import from Git*, pick the repo. Netlify detects Next.js automatically.
3. Add the environment variables from step 4, deploy, then set `NEXT_PUBLIC_SITE_URL` and the Supabase Site URL to the final address.

Vercel works the same way.

## AI front desk (milestone 2)

- **Website chat.** AI Front Desk → copy the one-line embed code onto any website, or share the chat link. Visitors get an answer in seconds, are asked about the address, damage and roof age, and can book an inspection (by the form or by telling the AI). Each booking creates a customer, a lead (`inspection_requested`), a *requested* appointment and inspection, and notifies the team. Nothing is confirmed until staff schedule it in Appointments.
- **AI answers** need `OPENAI_API_KEY`. Without it the chat still works and sends an honest holding reply.
- **Text messages (SMS)** need `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `SUPABASE_SECRET_KEY`. Each company saves its Twilio number in Integrations and points the number's webhook at `/api/channels/sms`. Signatures are verified.
- **Facebook Messenger** needs `META_APP_SECRET`, `META_VERIFY_TOKEN`, `CHANNEL_ENCRYPTION_KEY` and `SUPABASE_SECRET_KEY`. Each company saves its Page ID and Page token (stored AES-256-GCM encrypted). Webhook: `/api/channels/messenger`.
- **Staff** see every conversation in AI Front Desk, can reply (which hands the chat to a person and stops the AI) or leave internal notes.
- **Billing rule.** First month free (30 days). After that a month is billable only if the front desk booked 3+ inspections. Card collection needs Stripe (not connected yet).
- Migrations to run in the Supabase SQL editor, in order: `20261224100000_front_desk.sql`, `20261224110000_channels_and_billing.sql`.

## Tests

```bash
npm run lint && npx tsc --noEmit && npm run build
scripts/test-db.sh   # needs PostgreSQL 15+ binaries; runs the tenant-isolation suite
```

`scripts/test-db.sh` starts a throwaway PostgreSQL, loads a small stand-in for Supabase's `auth` schema
(`tests/sql/00_supabase_shim.sql`), applies every migration and runs `tests/sql/10_tenant_isolation_test.sql`.

## Security model

- Every business table has `organization_id`; RLS lets a row through only for active members whose role grants the
  needed permission (`public.has_permission`). Super admins are the only cross-tenant role.
- Child rows reference parents with composite keys `(organization_id, id)`, so no row can point at another company's data,
  and `organization_id` can never change after insert.
- Companies, memberships and invitations change only through `SECURITY DEFINER` functions that check permissions and
  role rank. Platform fields (company status, trial, subscriptions, super-admin flag) are not writable by users.
- Invitation tokens: 256-bit random, stored only as SHA-256, single use, 7-day expiry, bound to the invited email.
- Secrets (future WhatsApp tokens) live in the `private` schema, which the API does not expose.
- Audit log: triggers record who changed what on all key tables; entries cannot be edited or deleted by users.
- HTTP: CSP, HSTS, X-Frame-Options DENY, no-referrer leakage, sign-out is POST-only, redirect targets are validated.

## Backups

Supabase Pro includes daily backups; enable Point-in-Time Recovery for production. Before each migration, take a manual
backup from *Database → Backups*.
