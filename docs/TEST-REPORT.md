# Milestone 1 test report

Date: 3 December 2026. Scope: platform foundation (design system, app shell, database, auth, companies, team, audit log).

## Results

| Check | Result |
| --- | --- |
| TypeScript (`tsc --noEmit`) | Pass, 0 errors |
| ESLint | Pass, 0 errors, 0 warnings |
| Production build (`next build`) | Pass, 26 routes |
| Database: tenant isolation and permission suite (`scripts/test-db.sh`) | **60 of 60 pass** on PostgreSQL 16 |
| HTTP smoke tests against the production build | Pass (below) |

### Database tests (60)

Run on a throwaway PostgreSQL 16 with a stand-in for Supabase's `auth` schema. Two companies, seven users
(two owners, a manager, a sales rep, an inspector, an outsider, a super admin). Every expected refusal was
checked for the *right* reason (RLS, permission or business rule), not just any error.

- Company B cannot see, update, delete or link to company A's customers, dashboard numbers, audit log or staff profiles.
- Nobody can insert into another company, or move a row to another company.
- Invitations: only a hash is stored; wrong email, reuse, anonymous use and bad roles are refused; preview works before sign-in.
- Roles: sales rep, inspector and employee see only what their role allows; nobody can make themselves super admin or write audit entries, subscriptions or company status.
- Managers cannot invite or demote owners or other managers; the last owner cannot be removed or demoted.
- Estimates start as drafts; only owners and managers can approve; approval records who and when; unapproved estimates cannot be sent.
- Paused members lose access; suspended companies become read-only; the secrets schema is unreachable.
- Overview numbers are counted from real rows.

### HTTP smoke tests (production build)

- No Supabase configured: every page redirects to `/setup`, which explains what to set.
- Configured: `/login`, `/signup`, `/forgot-password` render; `/dashboard`, `/team`, `/reset-password` redirect to login and keep the return path.
- Invalid invitation links show "can't be used"; an invalid email link goes to `/login?error=link`, and `next=//evil.com` is ignored.
- `GET /auth/sign-out` is refused (405); sign-out is POST only.
- Security headers present: CSP, HSTS, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy; `X-Powered-By` removed.

## Not yet tested (needs your Supabase project)

These are built but could not run end to end here, because this environment can't host a full Supabase stack:

- Real sign-up, email confirmation, login and password reset emails
- Creating a company in the UI, inviting and accepting a team member, changing roles in the UI
- Dashboard, Team, Settings, Integrations, Billing and Automation pages while signed in
- Mobile and tablet layout in a real browser (the layout is responsive by design but has not been visually checked)

These are the first things to run once a Supabase project is connected.

## Features by status

| Status | Features |
| --- | --- |
| Working (tested at database and HTTP level) | Multi-company data isolation, roles and permissions, invitations, team management rules, audit log, estimate approval guard, security headers, route protection, setup screen |
| Built, needs Supabase to run | Sign-up, login, password reset, onboarding, dashboard counts with date filters, team page, activity history, company and profile settings, integration status, trial status |
| Needs credentials | AI front desk (OpenAI), emails (Resend), billing (Stripe), Google Calendar, WhatsApp (Meta, optional) |
| Not built yet (honest placeholders) | AI Front Desk, WhatsApp Inbox, Customers, Leads, Appointments, Inspections, Estimates, Projects, Analytics, automation engine, super admin console |

## Known issues

- "Today" and the date filters use UTC day boundaries, not the company's time zone. Fix planned for milestone 5 analytics.
- Invitation emails are not sent automatically yet: the owner copies the link. Automatic emails come with Resend (milestone 3).
- Logo upload waits for file storage (milestone 3).
- The notification bell is a placeholder until milestone 2.
- No rate limiting beyond Supabase Auth's built-in limits and the database caps (3 companies per owner, 50 invitations a day). App-level rate limiting comes with the public chat widget in milestone 2.

## Remaining deployment requirements

1. A Supabase project (URL and publishable key), with the migration run.
2. A private GitHub repository and a Netlify (or Vercel) site, separate from the demo.
3. Supabase Auth URL settings and, for production, custom SMTP.

## Milestone 2: AI front desk (2026-12-24)

| Area | Result |
| --- | --- |
| Database tests (`scripts/test-db.sh`) | 126 / 126 pass: tenant isolation, widget key and token checks, rate limits, booking validation, staff takeover, SMS/Messenger server-only functions, free month, 3+ bookings billing rule |
| Build and lint | `next build` and `eslint` pass |
| Local smoke test | `/widget.js` served; `/chat/*` frameable by any site, the app itself is not; webhooks reject unsigned requests (403/503) |
| Not yet tested live | AI answers (needs `OPENAI_API_KEY`), SMS (needs Twilio), Messenger (needs a Meta app), card payments (needs Stripe) |
