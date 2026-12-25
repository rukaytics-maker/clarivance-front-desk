import type { NextConfig } from "next";

// Security headers applied to every response. The CSP allows the app's own
// scripts plus the configured Supabase project for API and realtime calls.
const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
const supabaseOrigin = (() => { try { return supabaseUrl ? new URL(supabaseUrl).origin : ""; } catch { return ""; } })();
const supabaseWs = supabaseOrigin.replace(/^http/, "ws");

const cspFor = (frameAncestors: string) => [
  "default-src 'self'",
  // Next.js needs inline scripts for hydration; 'unsafe-eval' only in dev for fast refresh.
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${supabaseOrigin ? " " + supabaseOrigin : ""}`,
  "font-src 'self' data:",
  `connect-src 'self'${supabaseOrigin ? ` ${supabaseOrigin} ${supabaseWs}` : ""}`,
  `frame-ancestors ${frameAncestors}`,
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const sharedHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

// The app itself can never be framed. The website chat (/chat/...) is made to
// be embedded on customers' own websites, so any site may frame it.
const appHeaders = [
  { key: "Content-Security-Policy", value: cspFor("'none'") },
  { key: "X-Frame-Options", value: "DENY" },
  ...sharedHeaders,
];
const chatHeaders = [{ key: "Content-Security-Policy", value: cspFor("*") }, ...sharedHeaders];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/((?!chat/).*)", headers: appHeaders },
      { source: "/chat/:path*", headers: chatHeaders },
      { source: "/widget.js", headers: [{ key: "Cache-Control", value: "public, max-age=3600" }, { key: "Access-Control-Allow-Origin", value: "*" }] },
    ];
  },
};

export default nextConfig;
