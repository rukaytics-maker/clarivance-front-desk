import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleInbound, metaConfigured, verifyMeta } from "@/lib/front-desk/channels";

// Meta webhook for Facebook Messenger: https://YOUR-APP/api/channels/messenger
// Subscribe the app's Page webhook to the "messages" field.

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const token = process.env.META_VERIFY_TOKEN;
  if (token && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === token) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

type MessagingEvent = { sender?: { id?: string }; recipient?: { id?: string }; message?: { mid?: string; text?: string; is_echo?: boolean } };

export async function POST(req: NextRequest) {
  const db = createAdminClient();
  if (!db || !metaConfigured()) return new NextResponse("Messenger is not configured", { status: 503 });
  const raw = await req.text();
  if (!verifyMeta(raw, req.headers.get("x-hub-signature-256"))) return new NextResponse("Invalid signature", { status: 403 });
  let payload: { object?: string; entry?: { id?: string; messaging?: MessagingEvent[] }[] };
  try { payload = JSON.parse(raw); } catch { return new NextResponse("Bad request", { status: 400 }); }
  if (payload.object !== "page") return NextResponse.json({ ok: true });
  for (const entry of payload.entry ?? []) {
    for (const ev of entry.messaging ?? []) {
      const pageId = ev.recipient?.id ?? entry.id;
      const text = ev.message?.text;
      if (!pageId || !ev.sender?.id || !text || ev.message?.is_echo) continue;
      await handleInbound(db, "messenger", pageId, ev.sender.id, text, ev.message?.mid ?? null);
    }
  }
  return NextResponse.json({ ok: true });
}
