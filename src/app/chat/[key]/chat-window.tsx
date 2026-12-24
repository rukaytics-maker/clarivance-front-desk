"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarCheck, Loader2, Send, X } from "lucide-react";

export type WidgetConfig = {
  company_name: string;
  brand_color: string | null;
  assistant_name: string;
  greeting: string;
  phone: string | null;
  emergency_phone: string | null;
};

type Message = { id: string; sender_type: "customer" | "ai" | "staff" | "system"; body: string; created_at: string };
type Session = { conversationId: string; token: string };

const SERVICES: [string, string][] = [
  ["inspection", "Free roof inspection"],
  ["leak", "Leak"],
  ["storm_damage", "Storm or hail damage"],
  ["repair", "Repair"],
  ["replacement", "Roof replacement"],
  ["new_installation", "New roof"],
  ["maintenance", "Maintenance"],
  ["commercial", "Commercial roofing"],
  ["general", "Something else"],
];

async function call<T>(payload: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/widget", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const json = await res.json().catch(() => ({ error: "Something went wrong. Please try again." }));
  if (!res.ok) throw new Error(json.error ?? "Something went wrong. Please try again.");
  return json as T;
}

export function ChatWindow({ widgetKey, config, embedded }: { widgetKey: string; config: WidgetConfig; embedded: boolean }) {
  const storageKey = `cv_chat_${widgetKey}`;
  const accent = config.brand_color ?? "#5a45e0";
  const [session, setSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const [booked, setBooked] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const reset = useCallback(() => {
    localStorage.removeItem(storageKey);
    setSession(null);
    setMessages([]);
    setBooked(false);
  }, [storageKey]);

  // Resume an earlier chat from this browser.
  useEffect(() => {
    let saved: Session | null = null;
    try { saved = JSON.parse(localStorage.getItem(storageKey) ?? "null"); } catch { /* ignore */ }
    if (!saved?.conversationId || !saved?.token) return;
    call<{ messages: Message[] }>({ action: "messages", ...saved })
      .then((r) => { setSession(saved); setMessages(r.messages); })
      .catch(() => localStorage.removeItem(storageKey));
  }, [storageKey]);

  // Pick up staff replies while the chat is open.
  useEffect(() => {
    if (!session) return;
    const t = setInterval(() => {
      if (document.hidden) return;
      call<{ messages: Message[] }>({ action: "messages", ...session }).then((r) => setMessages(r.messages)).catch(() => {});
    }, 6000);
    return () => clearInterval(t);
  }, [session]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy, booking]);

  const ensureSession = async (): Promise<Session> => {
    if (session) return session;
    const r = await call<{ conversationId: string; token: string; messages: Message[] }>({ action: "start", key: widgetKey });
    const s = { conversationId: r.conversationId, token: r.token };
    localStorage.setItem(storageKey, JSON.stringify(s));
    setSession(s);
    setMessages(r.messages);
    return s;
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    setError(null);
    setText("");
    setMessages((m) => [...m, { id: "pending", sender_type: "customer", body: value, created_at: new Date().toISOString() }]);
    try {
      const s = await ensureSession();
      const r = await call<{ messages: Message[] }>({ action: "send", ...s, text: value });
      setMessages(r.messages);
    } catch (err) {
      setMessages((m) => m.filter((x) => x.id !== "pending"));
      setText(value);
      const msg = err instanceof Error ? err.message : "Something went wrong.";
      if (msg.includes("chat has ended")) reset();
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const book = async (fd: FormData) => {
    setBusy(true);
    setError(null);
    try {
      const s = await ensureSession();
      const r = await call<{ messages: Message[] }>({
        action: "book", ...s,
        fullName: fd.get("fullName"), phone: fd.get("phone"), email: fd.get("email"), address: fd.get("address"),
        serviceType: fd.get("serviceType"), preferredTime: fd.get("preferredTime"),
        notes: [
          fd.get("damage") ? `Problem: ${fd.get("damage")}` : "",
          fd.get("roofAge") ? `Roof age: ${fd.get("roofAge")}` : "",
          String(fd.get("notes") ?? ""),
        ].filter(Boolean).join("\n"),
      });
      setMessages(r.messages);
      setBooking(false);
      setBooked(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const shown: Message[] = messages.length
    ? messages
    : [{ id: "greeting", sender_type: "ai", body: config.greeting, created_at: "" }];
  const hasBooked = booked || messages.some((m) => m.sender_type === "system" && m.body.includes("inspection request is in"));

  const close = () => window.parent?.postMessage({ type: "clarivance-chat-close" }, "*");

  return (
    <main className={`flex h-dvh flex-col bg-white ${embedded ? "" : "mx-auto max-w-lg border-x border-line"}`} style={{ ["--accent" as string]: accent }}>
      <header className="flex items-center gap-3 px-4 py-3 text-white" style={{ background: accent }}>
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/20 text-sm font-bold" aria-hidden>
          {config.company_name.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{config.company_name}</p>
          <p className="truncate text-xs text-white/80">{config.assistant_name} · usually replies instantly</p>
        </div>
        {embedded && (
          <button type="button" onClick={close} className="rounded-md p-1.5 hover:bg-white/15" aria-label="Close chat">
            <X className="h-5 w-5" />
          </button>
        )}
      </header>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-4" aria-live="polite">
        {shown.map((m, i) => {
          const mine = m.sender_type === "customer";
          if (m.sender_type === "system") {
            return <p key={m.id + i} className="mx-auto max-w-[90%] rounded-lg bg-emerald-50 px-3 py-2 text-center text-xs font-medium text-emerald-800">{m.body}</p>;
          }
          return (
            <div key={m.id + i} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${mine ? "rounded-br-md text-white" : "rounded-bl-md border border-line bg-white text-ink"}`}
                style={mine ? { background: accent } : undefined}
              >
                {m.sender_type === "staff" && <span className="mb-0.5 block text-[11px] font-semibold text-muted">Team member</span>}
                {m.body}
              </div>
            </div>
          );
        })}
        {busy && !booking && (
          <div className="flex items-center gap-2 text-xs text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Typing…</div>
        )}

        {booking && (
          <form action={book} className="space-y-2.5 rounded-2xl border border-line bg-white p-4 text-sm">
            <p className="font-semibold text-ink">Book a free roof inspection</p>
            <p className="text-xs text-muted">The team will contact you to confirm a time.</p>
            <input name="fullName" required minLength={2} maxLength={160} placeholder="Your name" autoComplete="name" className="w-full rounded-lg border border-line px-3 py-2" />
            <input name="phone" type="tel" maxLength={32} placeholder="Phone" autoComplete="tel" className="w-full rounded-lg border border-line px-3 py-2" />
            <input name="email" type="email" maxLength={254} placeholder="Email (if no phone)" autoComplete="email" className="w-full rounded-lg border border-line px-3 py-2" />
            <input name="address" required minLength={3} maxLength={255} placeholder="Property address" autoComplete="street-address" className="w-full rounded-lg border border-line px-3 py-2" />
            <select name="serviceType" defaultValue="inspection" className="w-full rounded-lg border border-line bg-white px-3 py-2" aria-label="What do you need?">
              {SERVICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input name="damage" maxLength={300} placeholder="What's the problem? (e.g. leak over kitchen, missing shingles)" className="w-full rounded-lg border border-line px-3 py-2" />
            <select name="roofAge" defaultValue="" className="w-full rounded-lg border border-line bg-white px-3 py-2" aria-label="How old is the roof?">
              <option value="">How old is the roof? (optional)</option>
              <option>Under 5 years</option>
              <option>5 to 10 years</option>
              <option>10 to 20 years</option>
              <option>Over 20 years</option>
              <option>Not sure</option>
            </select>
            <input name="preferredTime" maxLength={200} placeholder="Best day or time (optional)" className="w-full rounded-lg border border-line px-3 py-2" />
            <textarea name="notes" maxLength={2000} rows={2} placeholder="Anything else? (optional)" className="w-full rounded-lg border border-line px-3 py-2" />
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={busy} className="flex-1 rounded-lg px-3 py-2 font-semibold text-white disabled:opacity-60" style={{ background: accent }}>
                {busy ? "Sending…" : "Send request"}
              </button>
              <button type="button" onClick={() => setBooking(false)} className="rounded-lg border border-line px-3 py-2 font-semibold text-ink">Cancel</button>
            </div>
          </form>
        )}
      </div>

      {error && <p role="alert" className="border-t border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">{error}</p>}

      {!booking && !hasBooked && (
        <div className="border-t border-line bg-white px-4 pt-3">
          <button type="button" onClick={() => { setBooking(true); setError(null); }} className="flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold" style={{ borderColor: accent, color: accent }}>
            <CalendarCheck className="h-4 w-4" aria-hidden /> Book a free inspection
          </button>
        </div>
      )}

      <form onSubmit={send} className="flex items-end gap-2 bg-white px-4 py-3">
        <label htmlFor="chat-input" className="sr-only">Message</label>
        <textarea
          id="chat-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
          rows={1}
          maxLength={1000}
          placeholder="Type your message…"
          className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-line px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
        />
        <button type="submit" disabled={busy || !text.trim()} className="grid h-10 w-10 place-items-center rounded-xl text-white disabled:opacity-50" style={{ background: accent }} aria-label="Send">
          <Send className="h-4 w-4" />
        </button>
      </form>
      <p className="bg-white pb-2 text-center text-[10px] text-slate-400">Powered by Clarivance</p>
    </main>
  );
}
