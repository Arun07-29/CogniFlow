"use client";

import * as React from "react";
import Link from "next/link";
import {
  Menu,
  Plus,
  Sparkles,
  DatabaseZap,
  ExternalLink,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface TopbarProps {
  onMenuToggle: () => void;
}

export function Topbar({ onMenuToggle }: TopbarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-20 w-full items-center justify-between gap-3 border-b border-border bg-background/95 px-4 md:px-8 backdrop-blur-md">
      {/* Left: Mobile Menu toggle */}
      <div className="flex items-center gap-3 min-w-0">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onMenuToggle}
          className="md:hidden shrink-0"
          aria-label="Toggle navigation menu"
        >
          <Menu className="size-4" />
        </Button>
      </div>

      {/* Right: Navigation Actions & Session Status */}
      <div className="flex items-center gap-2.5 shrink-0">
        <Link
          href="/showcase"
          target="_blank"
          rel="noopener noreferrer"
          className="hidden lg:inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors mr-1"
        >
          <span>Showcase</span>
          <ExternalLink className="size-3" />
        </Link>

        <Badge
          variant="outline"
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium border-border bg-secondary text-foreground"
        >
          <DatabaseZap className="size-3 text-foreground" />
          Auth Active
        </Badge>

        <Link
          href="/ai-studio"
          className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-border bg-background hover:bg-accent hover:text-accent-foreground px-3 text-xs font-medium h-8 transition-colors"
        >
          <Sparkles className="size-3.5 text-foreground" />
          <span>AI Studio</span>
        </Link>

        <Link
          href="/campaigns?create=1"
          className="inline-flex items-center gap-1 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 px-3 text-xs font-semibold h-8 transition-colors shadow-2xs"
        >
          <Plus className="size-3.5" />
          <span className="hidden xs:inline sm:inline">New Campaign</span>
        </Link>
      </div>
    </header>
  );
}
