import * as React from "react";
import { getCampaignsRoster } from "@/lib/campaigns";
import { getWorkspaceContext } from "@/lib/workspace";
import { CampaignsClient } from "./campaigns-client";

interface CampaignsPageProps {
  searchParams: Promise<{
    scope?: string | string[];
    create?: string | string[];
  }>;
}

function getSingleParam(
  value: string | string[] | undefined
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CampaignsPage({
  searchParams,
}: CampaignsPageProps) {
  const [resolvedSearchParams, workspace] = await Promise.all([
    searchParams,
    getWorkspaceContext(),
  ]);

  const rawScope = getSingleParam(resolvedSearchParams.scope);
  const rawCreate = getSingleParam(resolvedSearchParams.create);
  const scopeMode =
    rawScope === "all" || !workspace.activeBrandId ? "all" : "brand";
  const requestedBrandId =
    scopeMode === "brand" ? workspace.activeBrandId : null;

  const campaignsRes = await getCampaignsRoster({
    scopeMode,
    brandId: requestedBrandId,
  });

  return (
    <CampaignsClient
      initialCampaigns={campaignsRes.campaigns}
      initialError={campaignsRes.error ?? workspace.error}
      scopeMode={scopeMode}
      loadedBrandId={campaignsRes.loadedBrandId}
      totalOrganizationCampaigns={campaignsRes.totalOrganizationCampaigns}
      brandCounts={campaignsRes.brandCounts}
      openCreateOnLoad={rawCreate === "1" || rawCreate === "true"}
    />
  );
}
