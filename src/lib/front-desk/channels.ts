import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptSecret } from "@/lib/crypto";
import { bookingNotes, fallbackReply, writeReply, type WidgetContext } from "./ai";

// Shared handling for text messages (Twilio) and Facebook Messenger (Meta).

export type Channel = "sms" | "messenger";

export const twilioConfigured = () => Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);
export const metaConfigured = () => Boolean(process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN);
const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v26.0"}`;

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Twilio signs the full webhook URL plus the POST fields, sorted by name (HMAC-SHA1, base64). */
export function verifyTwilio(url: string, params: Record<string, string>, signature: string | null) {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token || !signature) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  return safeEqual(createHmac("sha1", token).update(data).digest("base64"), signature);
}

/** Meta signs the raw body with the app secret (HMAC-SHA256, "sha256=" + hex). */
export function verifyMeta(rawBody: string, signature: string | null) {
  const secret = process.env.META_APP_SECRET;
  if (!secret || !signature?.startsWith("sha256=")) return false;
  return safeEqual("sha256=" + createHmac("sha256", secret).update(rawBody).digest("hex"), signature);
}

export async function sendSms(from: string, to: string, body: string): Promise<{ id: string | null; error: string | null }> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) return { id: null, error: "Twilio is not configured" };
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ From: from, To: to, Body: body.slice(0, 1500) }),
  });
  const json = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
  return res.ok ? { id: json.sid ?? null, error: null } : { id: null, error: json.message ?? `Twilio error ${res.status}` };
}

export async function sendMessenger(pageToken: string, recipient: string, body: string): Promise<{ id: string | null; error: string | null }> {
  const res = await fetch(`${GRAPH}/me/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${pageToken}` },
    body: JSON.stringify({ recipient: { id: recipient }, messaging_type: "RESPONSE", message: { text: body.slice(0, 2000) } }),
  });
  const json = (await res.json().catch(() => ({}))) as { message_id?: string; error?: { message?: string } };
  return res.ok ? { id: json.message_id ?? null, error: null } : { id: null, error: json.error?.message ?? `Meta error ${res.status}` };
}

async function deliver(db: SupabaseClient, channel: Channel, integrationId: string, externalId: string, contact: string, body: string) {
  if (channel === "sms") return sendSms(externalId, contact, body);
  const { data: cipher } = await db.rpc("channel_get_secret", { p_integration: integrationId });
  if (!cipher) return { id: null, error: "No Facebook Page token saved" };
  try {
    return await sendMessenger(decryptSecret(cipher as string), contact, body);
  } catch {
    return { id: null, error: "Facebook Page token could not be read" };
  }
}

type Received = WidgetContext & { ignored?: string; conversation_id: string; integration_id: string };

/** Stores an inbound message, lets the AI answer (or book), and sends the answer back on the same channel. */
export async function handleInbound(
  db: SupabaseClient, channel: Channel, externalId: string, contact: string, text: string, messageId: string | null,
) {
  const { data, error } = await db.rpc("channel_receive", {
    p_channel: channel, p_external_id: externalId, p_contact: contact, p_body: text, p_external_message_id: messageId,
  });
  if (error) {
    console.error(`${channel} receive failed`, error.message);
    return;
  }
  const ctx = data as Received;
  if (ctx.ignored || !ctx.ai_should_reply) return;

  const ai = await writeReply(ctx);
  let reply = ai.text;
  if (ai.booking) {
    const b = ai.booking;
    const { error: bookError } = await db.rpc("channel_book_inspection", {
      p_conversation: ctx.conversation_id, p_full_name: b.full_name, p_phone: b.phone ?? "", p_email: b.email ?? "",
      p_address: b.address, p_service_type: b.service_type, p_preferred_time: b.preferred_time ?? "", p_notes: bookingNotes(b),
    });
    reply = bookError
      ? "Sorry, something went wrong sending your request. A team member will contact you shortly."
      : `Thanks ${b.full_name.split(" ")[0]}! Your inspection request is in. Our team will contact you to confirm a time.`;
  } else if (!reply) {
    const lastAi = [...ctx.history].reverse().find((m) => m.role === "ai");
    const fb = fallbackReply(ctx);
    reply = lastAi?.body === fb ? null : fb;
  }
  if (!reply) return;
  const sent = await deliver(db, channel, ctx.integration_id, externalId, contact, reply);
  if (sent.error) await db.rpc("channel_mark", { p_integration: ctx.integration_id, p_status: "error", p_error: sent.error });
  // A successful booking already saved its confirmation as a system message.
  if (!(ai.booking && !sent.error)) {
    await db.rpc("channel_save_reply", { p_conversation: ctx.conversation_id, p_body: reply, p_external_message_id: sent.id, p_error: sent.error });
  }
}

/** Sends a staff reply that was just saved in the app out over SMS or Messenger. */
export async function deliverStaffReply(db: SupabaseClient, conversationId: string, body: string) {
  const { data } = await db.rpc("conversation_delivery", { p_conversation: conversationId });
  const row = ((data ?? []) as { channel: string; contact: string | null; external_id: string; integration_id: string }[])[0];
  if (!row || !row.contact || (row.channel !== "sms" && row.channel !== "messenger")) return { error: null };
  const sent = await deliver(db, row.channel, row.integration_id, row.external_id, row.contact, body);
  if (sent.error) await db.rpc("channel_mark", { p_integration: row.integration_id, p_status: "error", p_error: sent.error });
  return { error: sent.error };
}
