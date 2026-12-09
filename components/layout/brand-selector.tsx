"use client";

import * as React from "react";
import { Check, ChevronsUpDown, Building2, AlertCircle } from "lucide-react";
import { useWorkspace } from "@/components/layout/workspace-provider";
import { cn } from "@/lib/utils";

interface BrandSelectorProps {
  className?: string;
}

export function BrandSelector({ className }: BrandSelectorProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const { organization, brands, activeBrand, error, isUpdating, selectBrand } =
    useWorkspace();
  const dropdownRef = React.useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  React.useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (error && brands.length === 0) {
    return (
      <div
        className={cn(
          "flex w-full items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive",
          className
        )}
      >
        <AlertCircle className="size-3.5 shrink-0" />
        <span className="truncate">Unable to load workspaces</span>
      </div>
    );
  }

  if (!activeBrand || brands.length === 0) {
    return (
      <div
        className={cn(
          "flex w-full items-center gap-2 rounded-lg border border-border bg-card/60 px-3 py-2 text-xs text-muted-foreground",
          className
        )}
      >
        <Building2 className="size-3.5 shrink-0" />
        <span className="truncate">No brand workspaces</span>
      </div>
    );
  }

  return (
    <div className={cn("relative", className)} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        disabled={isUpdating}
        className="flex w-full items-center justify-between gap-2.5 rounded-lg border border-border bg-card/60 px-3 py-2 text-left text-sm transition-all hover:bg-accent/50 hover:border-border/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 shadow-xs disabled:opacity-70"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground font-semibold text-xs shadow-xs">
            {activeBrand.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="flex flex-col min-w-0">
            <span className="truncate text-xs font-semibold text-foreground tracking-tight">
              {activeBrand.name}
            </span>
            <span className="truncate text-[10px] text-muted-foreground">
              {activeBrand.industry || "Brand Workspace"}
            </span>
          </div>
        </div>
        <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground/70" />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className="absolute left-0 top-full z-50 mt-1.5 w-60 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg backdrop-blur-md animate-in fade-in-0 zoom-in-95 duration-100"
        >
          <div className="px-2 py-1.5 text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
            Brand Workspaces
          </div>
          <div className="flex flex-col gap-0.5">
            {brands.map((brand) => {
              const isSelected = brand.id === activeBrand.id;
              return (
                <button
                  key={brand.id}
                  type="button"
                  onClick={() => {
                    selectBrand(brand.id);
                    setIsOpen(false);
                  }}
                  role="option"
                  aria-selected={isSelected}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                    isSelected
                      ? "bg-accent text-accent-foreground font-medium"
                      : "text-foreground hover:bg-muted/60"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded text-[11px] font-semibold",
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {brand.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="truncate text-xs font-medium">{brand.name}</span>
                      <span className="truncate text-[10px] text-muted-foreground">
                        {brand.industry || "Brand Workspace"}
                      </span>
                    </div>
                  </div>
                  {isSelected && <Check className="size-3.5 shrink-0 text-foreground" />}
                </button>
              );
            })}
          </div>

          <div className="my-1.5 border-t border-border/60" />

          <div className="px-2 py-1 flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Building2 className="size-3 shrink-0 text-muted-foreground" />
              <span className="truncate">
                {organization?.name || "Agency Workspace"}
              </span>
            </span>
            <span className="shrink-0 text-[10px] bg-muted px-1.5 py-0.5 rounded text-muted-foreground font-mono">
              {brands.length} {brands.length === 1 ? "Brand" : "Brands"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
