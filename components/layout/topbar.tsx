"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu,
  Plus,
  Sparkles,
  ExternalLink,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandAvatar } from "@/components/layout/brand-avatar";
import { useWorkspace } from "@/components/layout/workspace-provider";

interface TopbarProps {
  onMenuToggle: () => void;
}

const ROUTE_TITLES: Array<{ prefix: string; title: string }> = [
  { prefix: "/dashboard", title: "Dashboard" },
  { prefix: "/brands", title: "Brands" },
  { prefix: "/influencers", title: "Influencers" },
  { prefix: "/campaigns", title: "Campaigns" },
  { prefix: "/ai-studio", title: "AI Message Studio" },
  { prefix: "/outreach", title: "Outreach Tracking" },
  { prefix: "/settings", title: "Settings" },
];

export function Topbar({ onMenuToggle }: TopbarProps) {
  const pathname = usePathname();
  const { activeBrand } = useWorkspace();

  const currentSection = React.useMemo(() => {
    const match = ROUTE_TITLES.find(
      (r) => pathname === r.prefix || pathname?.startsWith(`${r.prefix}/`)
    );
    return match?.title ?? "Workspace";
  }, [pathname]);

  return (
    <header className="sticky top-0 z-30 flex h-20 w-full items-center justify-between gap-3 border-b border-border bg-background/95 px-4 md:px-8 backdrop-blur-md">
      {/* Left: Mobile Menu toggle + Active Workspace & Route Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onMenuToggle}
          className="md:hidden shrink-0 size-10"
          aria-label="Toggle navigation menu"
        >
          <Menu className="size-4" />
        </Button>

        <div className="flex items-center gap-2 min-w-0">
          {activeBrand && (
            <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-border/80 bg-muted/40 py-1 pl-1.5 pr-3 min-w-0">
              <BrandAvatar
                name={activeBrand.name}
                slug={activeBrand.slug}
                size="xs"
              />
              <span className="truncate max-w-[140px] text-xs font-semibold text-foreground">
                {activeBrand.name}
              </span>
            </div>
          )}

          <ChevronRight className="hidden sm:block size-3.5 text-muted-foreground shrink-0" />

          <span className="truncate text-xs sm:text-sm font-semibold text-foreground tracking-tight">
            {currentSection}
          </span>
        </div>
      </div>

      {/* Right: Navigation Actions */}
      <div className="flex items-center gap-2.5 shrink-0">
        <Link
          href="/showcase"
          target="_blank"
          rel="noopener noreferrer"
          className="hidden lg:inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-muted/30 hover:bg-muted/60 px-2.5 h-8 text-xs font-medium text-foreground transition-colors"
        >
          <span>Showcase</span>
          <ExternalLink className="size-3 text-muted-foreground" />
        </Link>

        <Link
          href="/ai-studio"
          className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-border bg-background hover:bg-accent hover:text-accent-foreground px-3 text-xs font-medium h-8 transition-colors"
        >
          <Sparkles className="size-3.5 text-foreground" />
          <span>AI Studio</span>
        </Link>

        <Link
          href="/campaigns?create=1"
          className="inline-flex items-center gap-1 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 px-3 text-xs font-semibold h-10 md:h-8 transition-colors shadow-2xs"
        >
          <Plus className="size-3.5" />
          <span className="hidden xs:inline sm:inline">New Campaign</span>
        </Link>
      </div>
    </header>
  );
}
