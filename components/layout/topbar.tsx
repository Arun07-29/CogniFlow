"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Menu,
  Search,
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
  const router = useRouter();
  const [quickQuery, setQuickQuery] = React.useState("");

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickQuery.trim();
    if (!trimmed) {
      router.push("/influencers");
      return;
    }
    const params = new URLSearchParams({ q: trimmed });
    router.push(`/influencers?${params.toString()}`);
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between gap-3 border-b border-border/80 bg-background/80 px-4 md:px-6 backdrop-blur-md">
      {/* Left: Mobile Menu toggle + Creator Quick Search */}
      <div className="flex items-center gap-3 flex-1 max-w-md min-w-0">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onMenuToggle}
          className="md:hidden shrink-0"
          aria-label="Toggle navigation menu"
        >
          <Menu className="size-4" />
        </Button>

        <form
          onSubmit={handleQuickSearch}
          className="relative w-full max-w-sm hidden sm:block"
        >
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="search"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Find creator in roster by name or @handle..."
            aria-label="Find creator in roster"
            className="w-full rounded-lg border border-border/80 bg-muted/40 py-1.5 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </form>
      </div>

      {/* Right: Navigation Actions & Session Status */}
      <div className="flex items-center gap-2.5 shrink-0">
        <Link
          href="/showcase"
          target="_blank"
          rel="noopener noreferrer"
          className="hidden lg:inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors mr-1"
        >
          <span>Showcase</span>
          <ExternalLink className="size-3" />
        </Link>

        <Badge
          variant="outline"
          className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
        >
          <DatabaseZap className="size-3" />
          Auth Active
        </Badge>

        <Link
          href="/ai-studio"
          className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-border bg-background hover:bg-accent hover:text-accent-foreground px-3 text-xs font-medium h-8 transition-colors"
        >
          <Sparkles className="size-3.5 text-primary" />
          <span>AI Studio</span>
        </Link>

        <Link
          href="/campaigns?create=1"
          className="inline-flex items-center gap-1 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 px-3 text-xs font-medium h-8 transition-colors shadow-2xs"
        >
          <Plus className="size-3.5" />
          <span className="hidden xs:inline sm:inline">New Campaign</span>
        </Link>
      </div>
    </header>
  );
}
