import * as React from "react";
import { getImportJobsHistory, getInfluencersRoster } from "@/lib/influencers";
import { getWorkspaceContext } from "@/lib/workspace";
import { InfluencersRosterClient } from "./influencers-roster-client";

interface InfluencersPageProps {
  searchParams: Promise<{
    scope?: string | string[];
    archived?: string | string[];
    q?: string | string[];
  }>;
}

function getSingleParam(
  value: string | string[] | undefined
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function InfluencersPage({
  searchParams,
}: InfluencersPageProps) {
  const [resolvedSearchParams, workspace] = await Promise.all([
    searchParams,
    getWorkspaceContext(),
  ]);

  const rawScope = getSingleParam(resolvedSearchParams.scope);
  const rawArchived = getSingleParam(resolvedSearchParams.archived);
  const initialQuery = getSingleParam(resolvedSearchParams.q) ?? "";
  const includeArchived = rawArchived === "1" || rawArchived === "true";

  const scopeMode =
    rawScope === "all" || !workspace.activeBrandId ? "all" : "brand";
  const requestedBrandId =
    scopeMode === "brand" ? workspace.activeBrandId : null;

  const [rosterRes, importJobsRes] = await Promise.all([
    getInfluencersRoster({
      brandId: requestedBrandId,
      includeArchived,
    }),
    getImportJobsHistory(),
  ]);

  return (
    <InfluencersRosterClient
      initialInfluencers={rosterRes.influencers}
      initialError={rosterRes.error ?? workspace.error}
      initialImportJobs={importJobsRes.jobs}
      initialImportJobsError={importJobsRes.error}
      scopeMode={scopeMode}
      loadedBrandId={rosterRes.loadedBrandId}
      includeArchived={includeArchived}
      totalCatalogCount={rosterRes.totalCatalogCount}
      brandCounts={rosterRes.brandCounts}
      initialSearchQuery={initialQuery}
    />
  );
}
