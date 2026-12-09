import * as React from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function BrandLogo({
  size = "md",
  className,
}: BrandLogoProps) {
  const heightClass =
    size === "lg"
      ? "h-20 w-auto"
      : size === "sm"
      ? "h-10 w-auto"
      : "h-12 w-auto";

  return (
    <div className={cn("inline-flex items-center shrink-0 bg-transparent", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/cogniflow-logo.png"
        alt="CogniFlow"
        className={cn("object-contain bg-transparent select-none", heightClass)}
      />
    </div>
  );
}
