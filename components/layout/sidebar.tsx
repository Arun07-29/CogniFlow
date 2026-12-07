"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  Users,
  Megaphone,
  Sparkles,
  Send,
  Settings,
  ShieldCheck,
  Layers,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandSelector } from "@/components/layout/brand-selector";
import { useWorkspace } from "@/components/layout/workspace-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/lib/actions/auth";

interface NavItemDef {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  badgeVariant?: "default" | "secondary" | "outline";
}

const PRIMARY_NAV_ITEMS: NavItemDef[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Brands",
    href: "/brands",
    icon: Building2,
    badge: "3",
    badgeVariant: "secondary",
  },
  {
    label: "Influencers",
    href: "/influencers",
    icon: Users,
  },
  {
    label: "Campaigns",
    href: "/campaigns",
    icon: Megaphone,
  },
  {
    label: "AI Message Studio",
    href: "/ai-studio",
    icon: Sparkles,
    badge: "AI",
    badgeVariant: "default",
  },
  {
    label: "Outreach Tracking",
    href: "/outreach",
    icon: Send,
  },
];

const SECONDARY_NAV_ITEMS: NavItemDef[] = [
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
  },
];

interface SidebarProps {
  className?: string;
  onNavigate?: () => void;
}

export function Sidebar({ className, onNavigate }: SidebarProps) {
  const pathname = usePathname();
  const { brands } = useWorkspace();

  const navItems = React.useMemo(
    () =>
      PRIMARY_NAV_ITEMS.map((item) =>
        item.href === "/brands"
          ? { ...item, badge: String(brands.length) }
          : item
      ),
    [brands.length]
  );

  return (
    <aside
      className={cn(
        "flex h-full w-64 flex-col border-r border-border bg-card text-card-foreground select-none",
        className
      )}
    >
      {/* 1. Header: Logo & Branding */}
      <div className="flex h-16 items-center gap-2.5 px-5 border-b border-border/70">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
          <Layers className="size-4.5" />
        </div>
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-sm tracking-tight text-foreground">
              CogniFlow
            </span>
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-mono text-muted-foreground">
              v0.1
            </Badge>
          </div>
          <span className="text-[11px] text-muted-foreground tracking-tight">
            AI Influencer Outreach
          </span>
        </div>
      </div>

      {/* 2. Workspace Selector */}
      <div className="px-4 py-3.5 border-b border-border/50">
        <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Current Workspace
        </label>
        <BrandSelector />
      </div>

      {/* 3. Main Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-5">
        <div>
          <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Platform Menu
          </div>
          <nav className="flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                (item.href !== "/dashboard" && pathname?.startsWith(item.href));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "group flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-all duration-150",
                    isActive
                      ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={cn(
                        "size-4 shrink-0 transition-colors",
                        isActive
                          ? "text-primary-foreground"
                          : "text-muted-foreground group-hover:text-foreground"
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>

                  {item.badge && (
                    <span
                      className={cn(
                        "rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition-colors",
                        isActive
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : item.badgeVariant === "default"
                          ? "bg-primary/10 text-primary"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div>
          <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Configuration
          </div>
          <nav className="flex flex-col gap-1">
            {SECONDARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "group flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={cn(
                        "size-4 shrink-0 transition-colors",
                        isActive
                          ? "text-primary-foreground"
                          : "text-muted-foreground group-hover:text-foreground"
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* 4. Bottom Agency User & Status footer */}
      <div className="border-t border-border/70 p-3 flex flex-col gap-2">
        <div className="rounded-lg bg-muted/40 p-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
              AD
            </div>
            <div className="flex flex-col min-w-0">
              <span className="truncate text-xs font-semibold text-foreground">
                Sole Administrator
              </span>
              <span className="truncate text-[10px] text-muted-foreground flex items-center gap-1">
                <ShieldCheck className="size-2.5 text-primary" />
                Verified Admin
              </span>
            </div>
          </div>
          <form action={logoutAction}>
            <Button
              type="submit"
              variant="ghost"
              size="icon-xs"
              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="size-3.5" />
            </Button>
          </form>
        </div>
      </div>
    </aside>
  );
}
