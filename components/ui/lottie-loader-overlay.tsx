"use client";

import * as React from "react";
import lottie from "lottie-web";
import loadingAnimation from "@/public/animations/loading.json";
import adminLoadingAnimation from "@/public/animations/admin-loading.json";

export type LoaderVariant = "default" | "admin";

export function LottieLoaderOverlay({
  variant = "default",
}: {
  variant?: LoaderVariant;
}) {
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const anim = lottie.loadAnimation({
      container,
      renderer: "svg",
      loop: true,
      autoplay: true,
      animationData:
        variant === "admin" ? adminLoadingAnimation : loadingAnimation,
      rendererSettings: {
        preserveAspectRatio: "xMidYMid meet",
      },
    });

    return () => {
      anim.destroy();
    };
  }, [variant]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-md animate-in fade-in-0 duration-150"
    >
      <div
        ref={containerRef}
        className="size-32 sm:size-40 select-none pointer-events-none"
      />
    </div>
  );
}
