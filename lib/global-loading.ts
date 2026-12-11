export interface AnchorClickDescriptor {
  href: string | null;
  target: string | null;
  hasDownload: boolean;
  defaultPrevented: boolean;
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/**
 * Determines whether clicking an anchor element represents a genuine internal
 * Next.js route transition that should trigger the global loading state.
 */
export function shouldTriggerRouteLoaderForAnchor(
  click: AnchorClickDescriptor,
  currentHref: string
): boolean {
  if (click.defaultPrevented) return false;
  if (click.button !== 0) return false;
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) {
    return false;
  }
  if (click.hasDownload) return false;
  if (click.target && click.target.toLowerCase() !== "_self") {
    return false;
  }

  const rawHref = click.href?.trim();
  if (!rawHref || rawHref.startsWith("#")) return false;
  if (/^(mailto:|tel:|javascript:)/i.test(rawHref)) return false;

  try {
    const current = new URL(currentHref, "http://localhost");
    const next = new URL(rawHref, current);

    if (next.origin !== current.origin) return false;

    const currentRoute = `${current.pathname}${current.search}`;
    const nextRoute = `${next.pathname}${next.search}`;
    return currentRoute !== nextRoute;
  } catch {
    return false;
  }
}

export interface GlobalLoadingStateSnapshot {
  suspenseCount: number;
  activeOperationKeys: ReadonlySet<string>;
  isRoutePending: boolean;
  routeDelayElapsed: boolean;
}

/**
 * Computes whether the single global Lottie overlay should be visible.
 * - Suspense fallbacks and explicit operations (like brand switching) show immediately.
 * - Client route transitions wait for a brief debounce (`routeDelayElapsed`) so
 *   instant cached transitions do not flicker.
 */
export function computeGlobalLoadingVisible(
  state: GlobalLoadingStateSnapshot
): boolean {
  if (state.suspenseCount > 0) return true;
  if (state.activeOperationKeys.size > 0) return true;
  if (state.isRoutePending && state.routeDelayElapsed) return true;
  return false;
}
