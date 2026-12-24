import { NextResponse, type NextRequest } from "next/server";
import { siteUrl } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleInbound, twilioConfigured, verifyTwilio } from "@/lib/front-desk/channels";

// Twilio "A message comes in" webhook: https://YOUR-APP/api/channels/sms (HTTP POST).
const EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';

export async function POST(req: NextRequest) {
  const db = createAdminClient();
  if (!db || !twilioConfigured()) return new NextResponse("SMS is not configured", { status: 503 });
  const form = await req.formData();
  const params: Record<string, string> = {};
  form.forEach((v, k) => { if (typeof v === "string") params[k] = v; });
  if (!verifyTwilio(`${siteUrl}/api/channels/sms`, params, req.headers.get("x-twilio-signature"))) {
    return new NextResponse("Invalid signature", { status: 403 });
  }
  const { From: from, To: to, Body: body, MessageSid: sid } = params;
  if (from && to && body?.trim()) {
    await handleInbound(db, "sms", to, from, body, sid ?? null);
  }
  return new NextResponse(EMPTY_TWIML, { headers: { "Content-Type": "text/xml" } });
}
