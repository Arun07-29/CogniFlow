import * as React from "react";
import { getOutreachPipeline } from "@/lib/outreach";
import { getWorkspaceContext } from "@/lib/workspace";
import { OutreachPipelineClient } from "./outreach-pipeline-client";

interface OutreachPageProps {
  searchParams: Promise<{
    scope?: string | string[];
    archived?: string | string[];
  }>;
}

function getSingleParam(
  value: string | string[] | undefined
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OutreachPage({ searchParams }: OutreachPageProps) {
  const [resolvedSearchParams, workspace] = await Promise.all([
    searchParams,
    getWorkspaceContext(),
  ]);

  const rawScope = getSingleParam(resolvedSearchParams.scope);
  const rawArchived = getSingleParam(resolvedSearchParams.archived);
  const includeArchived = rawArchived === "1" || rawArchived === "true";

  const scopeMode =
    rawScope === "all" || !workspace.activeBrandId ? "all" : "brand";
  const requestedBrandId =
    scopeMode === "brand" ? workspace.activeBrandId : null;

  const pipelineRes = await getOutreachPipeline({
    brandId: requestedBrandId,
    includeArchived,
  });

  // Safe after verifyAdminSession() (which calls connection()) inside getWorkspaceContext()
  const todayIsoDate = new Date().toISOString().slice(0, 10);

  return (
    <OutreachPipelineClient
      initialRecords={pipelineRes.records}
      initialCampaigns={pipelineRes.campaigns}
      initialError={pipelineRes.error ?? workspace.error}
      scopeMode={scopeMode}
      loadedBrandId={pipelineRes.loadedBrandId}
      includeArchived={includeArchived}
      totalOutreachCount={pipelineRes.totalOutreachCount}
      brandCounts={pipelineRes.brandCounts}
      todayIsoDate={todayIsoDate}
    />
  );
}
