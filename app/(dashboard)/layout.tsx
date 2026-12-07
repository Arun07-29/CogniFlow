import * as React from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { verifyAdminSession } from "@/lib/auth";
import { getWorkspaceContext } from "@/lib/workspace";

// This layout accesses cookies() for session verification — opt out of static
// shell prerender validation so Next.js does not error during build.
export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await verifyAdminSession();

  if (!session.isAuthenticated) {
    redirect("/login");
  }

  if (!session.isAdmin) {
    redirect("/login?error=unauthorized");
  }

  const workspace = await getWorkspaceContext();

  return (
    <AppShell
      organization={workspace.organization}
      brands={workspace.brands}
      initialActiveBrandId={workspace.activeBrandId}
      workspaceError={workspace.error}
    >
      {children}
    </AppShell>
  );
}
