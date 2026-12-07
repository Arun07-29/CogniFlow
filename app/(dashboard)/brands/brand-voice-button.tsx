"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, X, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { updateBrandProfileAction } from "@/lib/actions/brands";

interface BrandVoiceButtonProps {
  brand: {
    id: string;
    name: string;
    industry?: string;
    websiteUrl?: string;
    voiceGuidelines?: string;
    collaborationTerms?: string;
  };
}

export function BrandVoiceButton({ brand }: BrandVoiceButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = React.useState(false);
  const [industry, setIndustry] = React.useState(brand.industry ?? "");
  const [websiteUrl, setWebsiteUrl] = React.useState(brand.websiteUrl ?? "");
  const [voiceGuidelines, setVoiceGuidelines] = React.useState(
    brand.voiceGuidelines ?? ""
  );
  const [collaborationTerms, setCollaborationTerms] = React.useState(
    brand.collaborationTerms ?? ""
  );
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const handleOpen = () => {
    setIndustry(brand.industry ?? "");
    setWebsiteUrl(brand.websiteUrl ?? "");
    setVoiceGuidelines(brand.voiceGuidelines ?? "");
    setCollaborationTerms(brand.collaborationTerms ?? "");
    setError(null);
    setIsOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await updateBrandProfileAction(brand.id, {
        industry,
        websiteUrl,
        voiceGuidelines,
        collaborationTerms,
      });

      if (!res.success) {
        setError(res.error || "Unable to update brand profile.");
        return;
      }

      setIsOpen(false);
      router.refresh();
    });
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        onClick={handleOpen}
        className="gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <Pencil className="size-3" />
        <span>Edit Voice &amp; Terms</span>
      </Button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`brand-voice-title-${brand.id}`}
        >
          <Card className="w-full max-w-lg max-h-[90vh] flex flex-col border-border bg-card shadow-xl">
            <CardHeader className="p-5 pb-3 border-b border-border/60 flex flex-row items-start justify-between gap-4 shrink-0">
              <div>
                <CardTitle
                  id={`brand-voice-title-${brand.id}`}
                  className="text-base font-semibold"
                >
                  {brand.name} — Brand Voice &amp; Terms
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground mt-0.5">
                  AI Message Studio uses these verified guidelines and collaboration terms when drafting personalized outreach.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => !isPending && setIsOpen(false)}
                disabled={isPending}
                aria-label="Close modal"
              >
                <X className="size-4" />
              </Button>
            </CardHeader>

            <CardContent className="p-5 overflow-y-auto">
              <form
                onSubmit={handleSave}
                className="flex flex-col gap-4 text-xs"
              >
                {error && (
                  <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold text-foreground">
                      Industry / Category
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={industry}
                      disabled={isPending}
                      onChange={(e) => setIndustry(e.target.value)}
                      placeholder="e.g. Fashion & Beauty"
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold text-foreground">
                      Website URL
                    </label>
                    <input
                      type="url"
                      value={websiteUrl}
                      disabled={isPending}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://brand.com"
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold text-foreground">
                    Voice Guidelines
                  </label>
                  <textarea
                    rows={4}
                    maxLength={4000}
                    value={voiceGuidelines}
                    disabled={isPending}
                    onChange={(e) => setVoiceGuidelines(e.target.value)}
                    placeholder="Tone, key talking points, words to prefer or avoid..."
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground resize-y"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold text-foreground">
                    Default Collaboration Terms
                  </label>
                  <textarea
                    rows={3}
                    maxLength={4000}
                    value={collaborationTerms}
                    disabled={isPending}
                    onChange={(e) => setCollaborationTerms(e.target.value)}
                    placeholder="Gifting / barter / paid deliverable framework..."
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground resize-y"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/50">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsOpen(false)}
                    disabled={isPending}
                    className="text-xs h-8"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isPending}
                    className="text-xs h-8 gap-1.5"
                  >
                    {isPending && <Loader2 className="size-3.5 animate-spin" />}
                    <span>{isPending ? "Saving..." : "Save Brand Settings"}</span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
