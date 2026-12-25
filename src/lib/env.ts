// Central place for configuration. Public values are safe in the browser;
// everything else is read on the server only.

export const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
// Supabase's newer "publishable" key replaces the legacy "anon" key; accept either.
export const supabasePublicKey =
  (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublicKey);

export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").trim().replace(/\/$/, "");

/** Server-side: which optional integrations have their keys set (booleans only, never values). */
export function integrationConfig() {
  return {
    supabase: isSupabaseConfigured,
    supabaseServiceRole: Boolean(process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY),
    openai: Boolean(process.env.OPENAI_API_KEY),
    resend: Boolean(process.env.RESEND_API_KEY),
    stripe: Boolean(process.env.STRIPE_SECRET_KEY),
    meta: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET),
    messenger: Boolean(process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN && process.env.CHANNEL_ENCRYPTION_KEY),
    twilio: Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN),
    googleCalendar: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    n8n: Boolean(process.env.N8N_WEBHOOK_URL),
    sentry: Boolean(process.env.SENTRY_DSN),
  };
}
