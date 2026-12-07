import * as React from "react";
import { getDashboardAnalytics } from "@/lib/dashboard";
import { getWorkspaceContext } from "@/lib/workspace";
import { DashboardClient } from "./dashboard-client";

interface DashboardPageProps {
  searchParams: Promise<{
    scope?: string | string[];
  }>;
}

function getSingleParam(
  value: string | string[] | undefined
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function DashboardPage({
  searchParams,
}: DashboardPageProps) {
  const [resolvedSearchParams, workspace] = await Promise.all([
    searchParams,
    getWorkspaceContext(),
  ]);

  const rawScope = getSingleParam(resolvedSearchParams.scope);
  const scopeMode =
    rawScope === "all" || !workspace.activeBrandId ? "all" : "brand";
  const requestedBrandId =
    scopeMode === "brand" ? workspace.activeBrandId : null;

  const res = await getDashboardAnalytics({ brandId: requestedBrandId });

  return (
    <DashboardClient
      snapshot={res.snapshot}
      error={res.error ?? workspace.error}
    />
  );
}
