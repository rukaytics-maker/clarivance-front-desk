import type { Metadata } from "next";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { supabasePublicKey, supabaseUrl } from "@/lib/env";
import { ChatWindow, type WidgetConfig } from "./chat-window";

export const metadata: Metadata = { title: "Chat", robots: { index: false } };

export default async function ChatPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ embed?: string }> }) {
  const [{ key }, { embed }] = await Promise.all([params, searchParams]);
  let config: WidgetConfig | null = null;
  if (supabaseUrl && supabasePublicKey && /^[0-9a-f]{8,64}$/.test(key)) {
    const db = createSupabase(supabaseUrl, supabasePublicKey, { auth: { persistSession: false } });
    const { data } = await db.rpc("widget_config", { p_widget_key: key });
    config = ((data as WidgetConfig[] | null) ?? [])[0] ?? null;
  }

  if (!config) {
    return (
      <main className="grid min-h-dvh place-items-center bg-white p-6 text-center text-sm text-muted">
        This chat isn&apos;t available right now.
      </main>
    );
  }
  return <ChatWindow widgetKey={key} config={config} embedded={embed === "1"} />;
}
