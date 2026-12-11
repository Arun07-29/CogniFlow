import * as React from "react";
import { cn } from "@/lib/utils";
import { getBrandLogoMeta } from "@/lib/brand-logos";

interface BrandAvatarProps {
  name: string;
  slug?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandAvatarProps["size"]>, string> = {
  xs: "size-6 text-[10px]",
  sm: "size-7 text-xs",
  md: "size-10 text-sm",
  lg: "size-20 text-lg",
  xl: "size-52 sm:size-60 text-2xl",
};

export function BrandAvatar({
  name,
  slug,
  size = "md",
  className,
}: BrandAvatarProps) {
  const logo = getBrandLogoMeta(slug, name);
  const sizeClass = SIZE_CLASSES[size];
  const isContain = logo?.imgClass?.includes("object-contain");
  const containPadding =
    !isContain
      ? ""
      : size === "xl"
      ? "p-6"
      : size === "lg"
      ? "p-3"
      : size === "md"
      ? "p-1.5"
      : "p-1";

  if (logo) {
    return (
      <div
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-neutral-300/90 ring-2 ring-neutral-200/70 shadow-2xs",
          logo.bgClass,
          sizeClass,
          className
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logo.src}
          alt={logo.alt}
          className={cn(
            "h-full w-full select-none",
            logo.imgClass,
            containPadding,
            logo.imgPaddingClass
          )}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full border border-neutral-300/80 bg-primary text-primary-foreground font-bold shadow-2xs",
        sizeClass,
        className
      )}
    >
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
}
