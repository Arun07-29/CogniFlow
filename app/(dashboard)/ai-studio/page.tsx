import * as React from "react";
import { getAiStudioContext } from "@/lib/ai-studio";
import { getWorkspaceContext } from "@/lib/workspace";
import { AIStudioClient } from "./ai-studio-client";

export default async function AIStudioPage() {
  const workspace = await getWorkspaceContext();
  const studio = await getAiStudioContext(workspace.activeBrandId);

  return (
    <AIStudioClient
      initialCreators={studio.creators}
      initialCampaigns={studio.campaigns}
      initialGenerations={studio.generations}
      providerAvailability={studio.providerAvailability}
      loadedBrandId={studio.loadedBrandId}
      initialError={studio.error ?? workspace.error}
    />
  );
}
