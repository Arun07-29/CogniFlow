"use client";

import * as React from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { WorkspaceProvider } from "@/components/layout/workspace-provider";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Brand, Organization } from "@/types";

interface AppShellProps {
  organization: Organization | null;
  brands: Brand[];
  initialActiveBrandId: string | null;
  workspaceError?: string;
  children: React.ReactNode;
}

export function AppShell({
  organization,
  brands,
  initialActiveBrandId,
  workspaceError,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  return (
    <WorkspaceProvider
      organization={organization}
      brands={brands}
      initialActiveBrandId={initialActiveBrandId}
      error={workspaceError}
    >
      <div className="flex h-screen w-full overflow-hidden bg-background">
        {/* Desktop Sidebar (visible on md and up) */}
        <div className="hidden md:flex md:shrink-0">
          <Sidebar />
        </div>

        {/* Mobile Drawer Backdrop & Sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            {/* Dimmed backdrop */}
            <div
              className="fixed inset-0 bg-background/80 backdrop-blur-xs transition-opacity"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />

            {/* Drawer content */}
            <div className="relative flex w-full max-w-xs flex-1 flex-col bg-card shadow-2xl animate-in slide-in-from-left duration-200">
              <div className="absolute right-2 top-3 z-10">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                >
                  <X className="size-4" />
                </Button>
              </div>
              <Sidebar onNavigate={() => setMobileMenuOpen(false)} />
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex flex-1 flex-col overflow-hidden">
          <Topbar onMenuToggle={() => setMobileMenuOpen((prev) => !prev)} />
          <main className="flex-1 overflow-y-auto px-4 py-6 md:px-8 md:py-8 bg-muted/20">
            <div className="mx-auto max-w-7xl">{children}</div>
          </main>
        </div>
      </div>
    </WorkspaceProvider>
  );
}
