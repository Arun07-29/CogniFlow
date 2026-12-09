import * as React from "react";
import { Building2, AlertCircle } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getBrandsWithCampaignCounts } from "@/lib/workspace";
import { EnterWorkspaceButton } from "./enter-workspace-button";
import { CreateBrandModal } from "./create-brand-modal";

export default async function BrandsPage() {
  const { brands, error } = await getBrandsWithCampaignCounts();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
            Brand Workspaces
          </h1>
        </div>

        <CreateBrandModal />
      </div>

      {error ? (
        <Card className="border-destructive/40 bg-destructive/5 shadow-xs">
          <CardContent className="p-6 flex items-start gap-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1">
              <span className="font-semibold">
                Failed to load brand workspaces
              </span>
              <span className="text-destructive/90">{error}</span>
            </div>
          </CardContent>
        </Card>
      ) : brands.length === 0 ? (
        <Card className="border-border bg-card shadow-xs">
          <CardContent className="p-8 flex flex-col items-center justify-center text-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-foreground">
              <Building2 className="size-5" />
            </div>
            <h2 className="text-sm font-semibold text-foreground">
              No Brand Workspaces Yet
            </h2>
            <p className="text-xs text-muted-foreground max-w-md">
              Create a brand workspace to begin organizing influencers, campaigns, and outreach.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {brands.map((brand) => (
            <Card
              key={brand.id}
              className="border-border bg-card shadow-xs transition-colors hover:border-foreground/30"
            >
              <CardHeader className="p-5 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-sm shadow-2xs">
                    {brand.name.slice(0, 2).toUpperCase()}
                  </div>
                  <Badge
                    variant="secondary"
                    className="text-[11px] font-medium border border-border/70"
                  >
                    {brand.industry || "Brand Workspace"}
                  </Badge>
                </div>
                <CardTitle className="text-base font-bold mt-3 text-foreground">
                  {brand.name}
                </CardTitle>
              </CardHeader>

              <CardContent className="p-5 pt-2 flex flex-col gap-4">
                <div className="flex items-center justify-between text-xs border-t border-border/60 pt-3">
                  <span className="text-muted-foreground">Associated Campaigns</span>
                  <span className="font-semibold text-foreground">
                    {brand.campaignCount}
                  </span>
                </div>

                <EnterWorkspaceButton brandId={brand.id} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
