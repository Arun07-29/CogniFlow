// Root layout — wraps every page in the application.
// This file controls the <html> and <body> tags
// and provides the TooltipProvider required by shadcn/ui components.

import type { Metadata } from "next";
import { TooltipProvider } from "@/components/ui/tooltip";
import { GlobalLoadingProvider } from "@/components/ui/global-loading-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "CogniFlow — AI Influencer Outreach & Management",
  description:
    "Multi-tenant SaaS platform for AI-powered influencer relationship management and outreach.",
  icons: {
    icon: "/cogniflow-logo.png",
    apple: "/cogniflow-logo.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full bg-background text-foreground font-sans">
        <TooltipProvider>
          <GlobalLoadingProvider>{children}</GlobalLoadingProvider>
        </TooltipProvider>
      </body>
    </html>
  );
}
