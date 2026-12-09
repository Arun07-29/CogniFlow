import * as React from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  subtitle?: string;
  className?: string;
  showWordmark?: boolean;
}

export function BrandLogo({
  size = "md",
  subtitle,
  className,
  showWordmark = true,
}: BrandLogoProps) {
  const dimensionClass =
    size === "lg"
      ? "size-11 rounded-xl"
      : size === "sm"
      ? "size-8 rounded-lg"
      : "size-9 rounded-lg";

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div
        className={cn(
          "relative shrink-0 overflow-hidden border border-border bg-white shadow-2xs",
          dimensionClass
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/cogniflow-logo.jpg"
          alt="CogniFlow"
          className="h-full w-full object-contain p-0.5"
        />
      </div>
      {showWordmark && (
        <div className="flex flex-col min-w-0">
          <span
            className={cn(
              "font-bold tracking-tight text-foreground leading-tight",
              size === "lg" ? "text-xl" : "text-sm"
            )}
          >
            CogniFlow
          </span>
          {subtitle && (
            <span className="text-[11px] text-muted-foreground tracking-tight truncate">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
