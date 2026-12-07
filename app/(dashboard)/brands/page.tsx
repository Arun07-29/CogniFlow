import * as React from "react";
import { Building2, AlertCircle, ShieldCheck } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getBrandsWithCampaignCounts } from "@/lib/workspace";
import { EnterWorkspaceButton } from "./enter-workspace-button";
import { BrandVoiceButton } from "./brand-voice-button";

export default async function BrandsPage() {
  const { brands, error } = await getBrandsWithCampaignCounts();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
            Brand Workspaces
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
            Switch active client workspaces and configure brand voice guidelines and collaboration terms.
          </p>
        </div>

        <Badge
          variant="outline"
          className="text-[11px] font-medium border-primary/25 bg-primary/5 text-primary gap-1.5 self-start sm:self-auto py-1 px-2.5"
        >
          <ShieldCheck className="size-3.5" />
          Provisioned via Admin SQL
        </Badge>
      </div>

      {error ? (
        <Card className="border-destructive/40 bg-destructive/5 shadow-xs">
          <CardContent className="p-6 flex items-start gap-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1">
              <span className="font-semibold">
                Failed to load brand workspaces from Supabase
              </span>
              <span className="text-destructive/90">{error}</span>
            </div>
          </CardContent>
        </Card>
      ) : brands.length === 0 ? (
        <Card className="border-border/80 bg-card shadow-xs">
          <CardContent className="p-8 flex flex-col items-center justify-center text-center gap-2">
            <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Building2 className="size-5" />
            </div>
            <h2 className="text-sm font-semibold text-foreground">
              No Brand Workspaces Found
            </h2>
            <p className="text-xs text-muted-foreground max-w-md">
              No brands are currently provisioned for your organization in Supabase.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {brands.map((brand) => (
            <Card key={brand.id} className="border-border/80 bg-card shadow-xs">
              <CardHeader className="p-5 pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-sm">
                    {brand.name.slice(0, 2).toUpperCase()}
                  </div>
                  <Badge variant="secondary" className="text-[11px]">
                    {brand.industry || "Brand Workspace"}
                  </Badge>
                </div>
                <CardTitle className="text-base font-semibold mt-3 text-foreground">
                  {brand.name}
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Slug: /{brand.slug}
                </CardDescription>
              </CardHeader>

              <CardContent className="p-5 pt-2 flex flex-col gap-4">
                <div className="flex items-center justify-between text-xs border-t border-border/50 pt-3">
                  <span className="text-muted-foreground">Associated Campaigns</span>
                  <span className="font-semibold text-foreground">
                    {brand.campaignCount}
                  </span>
                </div>

                <div className="rounded-lg bg-muted/40 p-2.5 text-[11px] text-muted-foreground">
                  <div className="font-semibold text-foreground mb-0.5">
                    Voice Guidelines
                  </div>
                  {brand.voiceGuidelines
                    ? brand.voiceGuidelines
                    : "No brand voice guidelines configured yet."}
                </div>

                {brand.collaborationTerms && (
                  <div className="rounded-lg bg-muted/30 p-2.5 text-[11px] text-muted-foreground">
                    <div className="font-semibold text-foreground mb-0.5">
                      Collaboration Terms
                    </div>
                    {brand.collaborationTerms}
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  <EnterWorkspaceButton brandId={brand.id} />
                  <div className="flex justify-end">
                    <BrandVoiceButton brand={brand} />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
