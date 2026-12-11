"use client";

import * as React from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  LottieLoaderOverlay,
  type LoaderVariant,
} from "@/components/ui/lottie-loader-overlay";
import {
  computeGlobalLoadingVisible,
  shouldTriggerRouteLoaderForAnchor,
} from "@/lib/global-loading";

const ROUTE_DEBOUNCE_MS = 80;
const ROUTE_SAFETY_TIMEOUT_MS = 12000;

const ADMIN_ROUTE_PREFIXES = [
  "/dashboard",
  "/brands",
  "/influencers",
  "/outreach",
  "/campaigns",
  "/ai-studio",
  "/settings",
];

function isAdminRoutePath(pathname: string | null): boolean {
  if (!pathname) return false;
  return ADMIN_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

interface GlobalLoadingContextValue {
  isVisible: boolean;
  startOperation: (key: string) => void;
  stopOperation: (key: string) => void;
  registerSuspense: (variant?: LoaderVariant) => () => void;
}

const GlobalLoadingContext =
  React.createContext<GlobalLoadingContextValue | null>(null);

function RouteChangeObserver({
  onRouteSettled,
}: {
  onRouteSettled: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams?.toString() ?? ""}`;

  React.useEffect(() => {
    onRouteSettled();
  }, [routeKey, onRouteSettled]);

  return null;
}

export function GlobalLoadingProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [defaultSuspenseCount, setDefaultSuspenseCount] = React.useState(0);
  const [adminSuspenseCount, setAdminSuspenseCount] = React.useState(0);
  const [activeOperationKeys, setActiveOperationKeys] = React.useState<
    Set<string>
  >(() => new Set());
  const [isRoutePending, setIsRoutePending] = React.useState(false);
  const [routeDelayElapsed, setRouteDelayElapsed] = React.useState(false);
  const [pendingRouteVariant, setPendingRouteVariant] =
    React.useState<LoaderVariant>("default");

  const debounceTimerRef = React.useRef<number | null>(null);
  const safetyTimerRef = React.useRef<number | null>(null);

  const clearRouteTimers = React.useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const settleRouteTransition = React.useCallback(() => {
    clearRouteTimers();
    setIsRoutePending(false);
    setRouteDelayElapsed(false);
  }, [clearRouteTimers]);

  const beginRouteTransition = React.useCallback(
    (variant: LoaderVariant) => {
      clearRouteTimers();
      setPendingRouteVariant(variant);
      setIsRoutePending(true);
      setRouteDelayElapsed(false);

      debounceTimerRef.current = window.setTimeout(() => {
        setRouteDelayElapsed(true);
      }, ROUTE_DEBOUNCE_MS);

      safetyTimerRef.current = window.setTimeout(() => {
        setIsRoutePending(false);
        setRouteDelayElapsed(false);
      }, ROUTE_SAFETY_TIMEOUT_MS);
    },
    [clearRouteTimers]
  );

  React.useEffect(() => {
    function handleDocumentClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;

      const rawHref = anchor.getAttribute("href");
      const shouldTrigger = shouldTriggerRouteLoaderForAnchor(
        {
          href: rawHref,
          target: anchor.getAttribute("target"),
          hasDownload: anchor.hasAttribute("download"),
          defaultPrevented: event.defaultPrevented,
          button: event.button,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          shiftKey: event.shiftKey,
          altKey: event.altKey,
        },
        window.location.href
      );

      if (shouldTrigger && rawHref) {
        let targetPathname = pathname;
        try {
          targetPathname = new URL(rawHref, window.location.href).pathname;
        } catch {
          targetPathname = pathname;
        }
        const useAdminVariant =
          isAdminRoutePath(pathname) && isAdminRoutePath(targetPathname);
        beginRouteTransition(useAdminVariant ? "admin" : "default");
      }
    }

    function handlePopState() {
      beginRouteTransition(isAdminRoutePath(pathname) ? "admin" : "default");
    }

    document.addEventListener("click", handleDocumentClick);
    window.addEventListener("popstate", handlePopState);
    return () => {
      document.removeEventListener("click", handleDocumentClick);
      window.removeEventListener("popstate", handlePopState);
      clearRouteTimers();
    };
  }, [beginRouteTransition, clearRouteTimers, pathname]);

  const startOperation = React.useCallback((key: string) => {
    setActiveOperationKeys((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const stopOperation = React.useCallback((key: string) => {
    setActiveOperationKeys((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  }, []);

  const registerSuspense = React.useCallback(
    (variant: LoaderVariant = "default") => {
      const setter =
        variant === "admin" ? setAdminSuspenseCount : setDefaultSuspenseCount;
      setter((c) => c + 1);
      return () => {
        setter((c) => Math.max(0, c - 1));
      };
    },
    []
  );

  const suspenseCount = defaultSuspenseCount + adminSuspenseCount;

  const isVisible = React.useMemo(
    () =>
      computeGlobalLoadingVisible({
        suspenseCount,
        activeOperationKeys,
        isRoutePending,
        routeDelayElapsed,
      }),
    [suspenseCount, activeOperationKeys, isRoutePending, routeDelayElapsed]
  );

  // Preserve default animation for Login, Showcase, Root, and Brand Switching;
  // use the dedicated admin animation for admin route loaders and admin navigation.
  const activeVariant: LoaderVariant = React.useMemo(() => {
    if (defaultSuspenseCount > 0 || activeOperationKeys.size > 0) {
      return "default";
    }
    if (adminSuspenseCount > 0) {
      return "admin";
    }
    return pendingRouteVariant;
  }, [
    defaultSuspenseCount,
    adminSuspenseCount,
    activeOperationKeys.size,
    pendingRouteVariant,
  ]);

  const value = React.useMemo<GlobalLoadingContextValue>(
    () => ({
      isVisible,
      startOperation,
      stopOperation,
      registerSuspense,
    }),
    [isVisible, startOperation, stopOperation, registerSuspense]
  );

  return (
    <GlobalLoadingContext.Provider value={value}>
      <React.Suspense fallback={null}>
        <RouteChangeObserver onRouteSettled={settleRouteTransition} />
      </React.Suspense>
      {children}
      {isVisible && <LottieLoaderOverlay variant={activeVariant} />}
    </GlobalLoadingContext.Provider>
  );
}

export function useGlobalLoading(): GlobalLoadingContextValue | null {
  return React.useContext(GlobalLoadingContext);
}

export function useLoadingOperation(key: string, active: boolean): void {
  const ctx = React.useContext(GlobalLoadingContext);
  const startOperation = ctx?.startOperation;
  const stopOperation = ctx?.stopOperation;

  React.useEffect(() => {
    if (!startOperation || !stopOperation) return;
    if (active) {
      startOperation(key);
      return () => stopOperation(key);
    }
    stopOperation(key);
  }, [key, active, startOperation, stopOperation]);
}

export function SuspenseLoadingBridge({
  variant = "default",
}: {
  variant?: LoaderVariant;
}) {
  const ctx = React.useContext(GlobalLoadingContext);
  const registerSuspense = ctx?.registerSuspense;

  React.useLayoutEffect(() => {
    if (!registerSuspense) return;
    return registerSuspense(variant);
  }, [registerSuspense, variant]);

  if (!ctx) {
    return <LottieLoaderOverlay variant={variant} />;
  }

  return null;
}
