"use client";

import * as React from "react";
import { Building2, Layers } from "lucide-react";
import { BrandAvatar } from "@/components/layout/brand-avatar";
import type { Brand } from "@/types";

interface WorkspaceScopeBarProps {
  scopeMode: "brand" | "all";
  activeBrand: Brand | null;
  activeBrandCount?: number | null;
  allBrandsCount?: number | null;
  allBrandsLabel?: string;
  isDisabled?: boolean;
  helperText?: string;
  ariaLabel?: string;
  onSelectBrandScope: () => void;
  onSelectAllScope: () => void;
  rightSlot?: React.ReactNode;
}

export function WorkspaceScopeBar({
  scopeMode,
  activeBrand,
  activeBrandCount,
  allBrandsCount,
  allBrandsLabel = "All Brands",
  isDisabled = false,
  helperText,
  ariaLabel = "Workspace scope",
  onSelectBrandScope,
  onSelectAllScope,
  rightSlot,
}: WorkspaceScopeBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border/80 bg-card px-4 py-2.5 shadow-xs">
      <div
        className="inline-flex flex-wrap items-center rounded-lg border border-border bg-muted/40 p-0.5"
        role="tablist"
        aria-label={ariaLabel}
      >
        {activeBrand && (
          <button
            type="button"
            role="tab"
            aria-selected={scopeMode === "brand"}
            disabled={isDisabled}
            onClick={onSelectBrandScope}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 min-h-10 md:min-h-8 py-1.5 text-xs font-semibold transition-colors ${
              scopeMode === "brand"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <BrandAvatar
              name={activeBrand.name}
              slug={activeBrand.slug}
              size="xs"
              className="size-4 border-0 ring-0"
            />
            <span>{activeBrand.name}</span>
            {typeof activeBrandCount === "number" && (
              <span className="rounded bg-background/70 px-1.5 py-0.5 text-[10px] font-mono tabular-nums text-foreground">
                {activeBrandCount}
              </span>
            )}
          </button>
        )}

        {!activeBrand && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-muted-foreground">
            <Building2 className="size-3.5" />
            <span>No brand selected</span>
          </span>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={scopeMode === "all"}
          disabled={isDisabled}
          onClick={onSelectAllScope}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 min-h-10 md:min-h-8 py-1.5 text-xs font-semibold transition-colors ${
            scopeMode === "all"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Layers className="size-3.5" />
          <span>{allBrandsLabel}</span>
          {typeof allBrandsCount === "number" && (
            <span className="rounded bg-background/70 px-1.5 py-0.5 text-[10px] font-mono tabular-nums text-foreground">
              {allBrandsCount}
            </span>
          )}
        </button>
      </div>

      {rightSlot ?? (
        helperText ? (
          <span className="text-[11px] text-muted-foreground">{helperText}</span>
        ) : null
      )}
    </div>
  );
}
