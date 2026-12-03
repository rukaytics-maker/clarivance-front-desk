import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { requirePermission } from "@/lib/auth";

export const metadata: Metadata = { title: "Appointments" };

export default async function Page() {
  await requirePermission("appointments.read");
  return (
    <ComingSoon
      title="Appointments"
      description="Your team's schedule, with real slot reservations."
      icon={CalendarDays}
      milestone={3}
      needs="Resend for email; Google Calendar optional"
      features={[
        "Calendar by day, week and inspector",
        "Availability rules",
        "A booking is only confirmed once the slot is reserved",
        "Reminders",
        "Rescheduling and cancellation",
        "Optional Google Calendar sync",
      ]}
    />
  );
}
