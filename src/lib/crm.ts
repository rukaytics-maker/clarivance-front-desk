// Shared CRM option lists (match the CHECK constraints in the database).
export const LEAD_STATUSES = [
  "new", "contacted", "qualified", "inspection_requested", "inspection_scheduled",
  "estimate_prepared", "estimate_sent", "negotiation", "won", "lost",
] as const;
export const SERVICES = ["inspection", "repair", "leak", "storm_damage", "replacement", "new_installation", "maintenance", "commercial", "general"] as const;
export const SOURCES = ["website_chat", "phone", "referral", "google", "facebook", "door_knocking", "whatsapp", "sms", "other"] as const;
export const nice = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
