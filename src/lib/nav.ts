import {
  LayoutDashboard, Bot, MessageCircle, Users, Target, CalendarDays, ClipboardCheck, FileText,
  HardHat, Workflow, BarChart3, UserCog, Plug, Settings, CreditCard, type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Permission needed to see the item. */
  permission?: string;
  /** Milestone in which the module becomes functional (1 = available now). */
  milestone: number;
  optional?: boolean;
};

/** The milestone that is live now. Items from later milestones show a "Soon" badge. */
export const CURRENT_MILESTONE = 2;

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, milestone: 1 },
  { href: "/front-desk", label: "AI Front Desk", icon: Bot, permission: "conversations.read", milestone: 2 },
  { href: "/whatsapp", label: "WhatsApp Inbox", icon: MessageCircle, permission: "conversations.read", milestone: 4, optional: true },
  { href: "/customers", label: "Customers / CRM", icon: Users, permission: "customers.read", milestone: 2 },
  { href: "/leads", label: "Leads", icon: Target, permission: "leads.read", milestone: 2 },
  { href: "/appointments", label: "Appointments", icon: CalendarDays, permission: "appointments.read", milestone: 2 },
  { href: "/inspections", label: "Inspections", icon: ClipboardCheck, permission: "inspections.read", milestone: 3 },
  { href: "/estimates", label: "Estimates & Proposals", icon: FileText, permission: "estimates.read", milestone: 3 },
  { href: "/projects", label: "Projects", icon: HardHat, permission: "projects.read", milestone: 5 },
  { href: "/automation", label: "Automation", icon: Workflow, permission: "automation.manage", milestone: 5 },
  { href: "/analytics", label: "Analytics & Reports", icon: BarChart3, permission: "analytics.read", milestone: 5 },
  { href: "/team", label: "Team Management", icon: UserCog, milestone: 1 },
  { href: "/integrations", label: "Integrations", icon: Plug, permission: "integrations.manage", milestone: 1 },
  { href: "/settings", label: "Settings", icon: Settings, milestone: 1 },
  { href: "/billing", label: "Billing & Subscription", icon: CreditCard, permission: "billing.manage", milestone: 1 },
];
