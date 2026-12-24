import { createClient as createSupabase } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { supabasePublicKey, supabaseUrl } from "@/lib/env";
import { bookingNotes, fallbackReply, writeReply, type WidgetContext } from "@/lib/front-desk/ai";

// Public endpoint for the website chat window. It acts as an anonymous
// visitor (publishable key, no session): the database functions check the
// widget key, the conversation token and rate limits.

const session = { conversationId: z.string().uuid(), token: z.string().regex(/^[0-9a-f]{64}$/) };
const SERVICES = ["inspection", "repair", "leak", "storm_damage", "replacement", "new_installation", "maintenance", "commercial", "general"] as const;

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), key: z.string().min(8).max(64) }),
  z.object({ action: z.literal("messages"), ...session }),
  z.object({ action: z.literal("send"), ...session, text: z.string().trim().min(1).max(1000) }),
  z.object({
    action: z.literal("book"),
    ...session,
    fullName: z.string().trim().min(2).max(160),
    phone: z.string().trim().max(32).default(""),
    email: z.string().trim().max(254).default(""),
    address: z.string().trim().min(3).max(255),
    serviceType: z.enum(SERVICES),
    preferredTime: z.string().trim().max(200).default(""),
    notes: z.string().trim().max(2000).default(""),
  }),
]);

const FRIENDLY: Record<string, string> = {
  rate_limited: "You're sending messages very quickly. Please wait a minute and try again.",
  invalid_session: "This chat has ended. Refresh the page to start a new one.",
  widget_not_found: "This chat isn't available right now.",
  contact_required: "Please give a phone number or an email so the team can reach you.",
  invalid_phone: "That phone number doesn't look right.",
  invalid_email: "That email address doesn't look right.",
  invalid_address: "Please enter the property address.",
  invalid_name: "Please enter your name.",
};

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function dbError(err: { message?: string } | null) {
  const code = Object.keys(FRIENDLY).find((k) => err?.message?.includes(k));
  if (code) return fail(FRIENDLY[code], code === "rate_limited" ? 429 : 400);
  console.error("widget db error", err?.message);
  return fail("Something went wrong. Please try again.", 500);
}

export async function POST(req: NextRequest) {
  if (!supabaseUrl || !supabasePublicKey) return fail("Chat is not set up yet.", 503);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Please check the details and try again.");
  const input = parsed.data;
  const db = createSupabase(supabaseUrl, supabasePublicKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const loadMessages = async (conversationId: string, token: string) => {
    const { data, error } = await db.rpc("widget_messages", { p_conversation: conversationId, p_token: token });
    return { data: (data ?? []) as { id: string; sender_type: string; body: string; created_at: string }[], error };
  };

  if (input.action === "start") {
    const { data, error } = await db.rpc("widget_start", { p_widget_key: input.key });
    if (error) return dbError(error);
    const row = (data as { conversation_id: string; token: string }[])[0];
    const msgs = await loadMessages(row.conversation_id, row.token);
    return NextResponse.json({ conversationId: row.conversation_id, token: row.token, messages: msgs.data });
  }

  if (input.action === "messages") {
    const msgs = await loadMessages(input.conversationId, input.token);
    if (msgs.error) return dbError(msgs.error);
    return NextResponse.json({ messages: msgs.data });
  }

  if (input.action === "send") {
    const { data, error } = await db.rpc("widget_send", { p_conversation: input.conversationId, p_token: input.token, p_body: input.text });
    if (error) return dbError(error);
    const ctx = data as WidgetContext;
    if (ctx.ai_should_reply) {
      const ai = await writeReply(ctx);
      let reply = ai.text;
      if (ai.booking) {
        const b = ai.booking;
        const { error: bookError } = await db.rpc("widget_book_inspection", {
          p_conversation: input.conversationId, p_token: input.token, p_full_name: b.full_name, p_phone: b.phone ?? "",
          p_email: b.email ?? "", p_address: b.address, p_service_type: b.service_type,
          p_preferred_time: b.preferred_time ?? "", p_notes: bookingNotes(b),
        });
        // On success the database adds the confirmation message itself.
        reply = bookError ? "Sorry, I couldn't send that request. Please use the \"Book a free inspection\" button below." : null;
      } else if (!reply) {
        // Don't repeat the same holding message after every visitor message.
        const lastAi = [...ctx.history].reverse().find((m) => m.role === "ai");
        const fb = fallbackReply(ctx);
        reply = lastAi?.body === fb ? null : fb;
      }
      if (reply) {
        const { error: replyError } = await db.rpc("widget_ai_reply", { p_conversation: input.conversationId, p_token: input.token, p_body: reply });
        if (replyError && !replyError.message?.includes("rate_limited")) console.error("widget reply save failed", replyError.message);
      }
    }
    const msgs = await loadMessages(input.conversationId, input.token);
    return NextResponse.json({ messages: msgs.data });
  }

  // book
  if (!input.phone && !input.email) return fail(FRIENDLY.contact_required);
  const { error } = await db.rpc("widget_book_inspection", {
    p_conversation: input.conversationId, p_token: input.token, p_full_name: input.fullName, p_phone: input.phone,
    p_email: input.email, p_address: input.address, p_service_type: input.serviceType,
    p_preferred_time: input.preferredTime, p_notes: input.notes,
  });
  if (error) return dbError(error);
  const msgs = await loadMessages(input.conversationId, input.token);
  return NextResponse.json({ booked: true, messages: msgs.data });
}
