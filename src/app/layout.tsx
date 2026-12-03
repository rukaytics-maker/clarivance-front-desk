import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/toaster";

export const metadata: Metadata = {
  title: { default: "Clarivance Roofing Platform", template: "%s · Clarivance" },
  description: "AI front desk, CRM, scheduling and estimates for roofing companies.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0b1530", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
