"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { setActiveBrandAction } from "@/lib/actions/workspace";
import { useLoadingOperation } from "@/components/ui/global-loading-provider";
import type { Brand, Organization } from "@/types";

interface WorkspaceContextValue {
  organization: Organization | null;
  brands: Brand[];
  activeBrandId: string | null;
  activeBrand: Brand | null;
  error?: string;
  isUpdating: boolean;
  selectBrand: (brandId: string) => void;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

interface WorkspaceProviderProps {
  organization: Organization | null;
  brands: Brand[];
  initialActiveBrandId: string | null;
  error?: string;
  children: React.ReactNode;
}

export function WorkspaceProvider({
  organization,
  brands,
  initialActiveBrandId,
  error,
  children,
}: WorkspaceProviderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [optimisticBrandId, setOptimisticBrandId] = React.useOptimistic(
    initialActiveBrandId
  );
  const [selectionError, setSelectionError] = React.useState<string | undefined>(
    undefined
  );
  const [isPending, startTransition] = React.useTransition();

  useLoadingOperation("workspace-brand-switch", isPending);

  const activeBrand = React.useMemo(() => {
    if (brands.length === 0) return null;
    return (
      brands.find((brand) => brand.id === optimisticBrandId) ??
      brands[0] ??
      null
    );
  }, [brands, optimisticBrandId]);

  const selectBrand = React.useCallback(
    (brandId: string) => {
      const isOnAllScopePage =
        (pathname === "/dashboard" ||
          pathname === "/influencers" ||
          pathname === "/outreach") &&
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("scope") === "all";

      if (!brandId || (brandId === activeBrand?.id && !isOnAllScopePage)) {
        return;
      }

      setSelectionError(undefined);

      startTransition(async () => {
        if (brandId !== activeBrand?.id) {
          setOptimisticBrandId(brandId);
          const result = await setActiveBrandAction(brandId);
          if (!result.success) {
            setSelectionError(
              result.error || "Failed to switch brand workspace."
            );
            return;
          }
        }

        if (isOnAllScopePage) {
          const params = new URLSearchParams(window.location.search);
          params.delete("scope");
          const nextQuery = params.toString();
          router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname);
        } else {
          router.refresh();
        }
      });
    },
    [activeBrand?.id, pathname, router, setOptimisticBrandId]
  );

  const value = React.useMemo<WorkspaceContextValue>(
    () => ({
      organization,
      brands,
      activeBrandId: activeBrand?.id ?? null,
      activeBrand,
      error: selectionError ?? error,
      isUpdating: isPending,
      selectBrand,
    }),
    [
      organization,
      brands,
      activeBrand,
      selectionError,
      error,
      isPending,
      selectBrand,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider.");
  }
  return ctx;
}
