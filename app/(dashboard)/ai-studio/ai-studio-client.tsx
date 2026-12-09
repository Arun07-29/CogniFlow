"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  RefreshCw,
  Save,
  Copy,
  Check,
  AlertCircle,
  Loader2,
  Camera,
  ExternalLink,
  Search,
  History,
  ArrowRight,
  Shield,
  Users,
  MessageSquareQuote,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/layout/workspace-provider";
import { AI_TONE_OPTIONS } from "@/lib/ai/prompt-builder";
import { generateAiOutreachAction } from "@/lib/actions/ai-studio";
import { createOutreachDraftAction } from "@/lib/actions/outreach";
import { OutreachStatusBadge } from "../outreach/outreach-status-badge";
import type {
  AiGenerationHistoryRecord,
  AiMessageTone,
  AiProviderAvailability,
  AiStudioCreatorOption,
  OutreachCampaignSummary,
  OutreachMessageType,
} from "@/types";

interface AIStudioClientProps {
  initialCreators: AiStudioCreatorOption[];
  initialCampaigns: OutreachCampaignSummary[];
  initialGenerations: AiGenerationHistoryRecord[];
  providerAvailability: AiProviderAvailability[];
  loadedBrandId: string | null;
  initialError?: string;
}

function formatNumber(val: number | null, suffix = ""): string {
  if (val === null || val === undefined) return "Not recorded";
  return `${val.toLocaleString("en-US")}${suffix}`;
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatMessageTypeLabel(type: OutreachMessageType | undefined): string {
  return type === "follow_up" ? "Follow-up" : "Initial Outreach";
}

function formatToneLabel(toneId: AiMessageTone | undefined): string {
  const found = AI_TONE_OPTIONS.find((t) => t.id === toneId);
  return found ? found.label : "Personalized";
}

function sanitizeStudioError(rawError: string | undefined): string {
  if (!rawError) {
    return "Unable to generate a personalized draft right now. Please try again shortly.";
  }
  const lowered = rawError.toLowerCase();
  if (
    lowered.includes("gemini") ||
    lowered.includes("groq") ||
    lowered.includes("ollama") ||
    lowered.includes("openai") ||
    lowered.includes("anthropic") ||
    lowered.includes("api_key") ||
    lowered.includes("api key")
  ) {
    return "AI drafting service is currently unavailable. Please verify your workspace AI configuration or try again shortly.";
  }
  return rawError;
}

export function AIStudioClient({
  initialCreators,
  initialCampaigns,
  initialGenerations,
  providerAvailability,
  loadedBrandId,
  initialError,
}: AIStudioClientProps) {
  const router = useRouter();
  const {
    brands,
    activeBrand,
    isUpdating: isWorkspaceUpdating,
    selectBrand,
  } = useWorkspace();

  const isAssistantAvailable = React.useMemo(
    () =>
      providerAvailability.some(
        (p) => p.isConfigured && !p.unavailableReason
      ),
    [providerAvailability]
  );

  const [creatorSearch, setCreatorSearch] = React.useState("");
  const [selectedInfluencerId, setSelectedInfluencerId] = React.useState<string>(
    initialCreators[0]?.influencerId ?? ""
  );
  const [selectedCampaignId, setSelectedCampaignId] = React.useState<string>("");
  const [messageType, setMessageType] =
    React.useState<OutreachMessageType>("initial_outreach");
  const [tone, setTone] = React.useState<AiMessageTone>("friendly");
  const [additionalFocus, setAdditionalFocus] = React.useState("");
  const [customMessage, setCustomMessage] = React.useState("");

  // Active editor state (editable before saving draft)
  const [activeGeneration, setActiveGeneration] =
    React.useState<AiGenerationHistoryRecord | null>(null);
  const [editorText, setEditorText] = React.useState("");
  const [localGenerations, setLocalGenerations] =
    React.useState<AiGenerationHistoryRecord[]>(initialGenerations);

  const [copiedEditor, setCopiedEditor] = React.useState(false);

  const [isGenerating, startGenerateTransition] = React.useTransition();
  const [isSavingDraft, startSaveTransition] = React.useTransition();

  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const effectiveGenerations = React.useMemo(() => {
    const map = new Map<string, AiGenerationHistoryRecord>();
    for (const g of localGenerations) map.set(g.id, g);
    for (const g of initialGenerations) map.set(g.id, g);
    return Array.from(map.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }, [localGenerations, initialGenerations]);

  const filteredCreators = React.useMemo(() => {
    const q = creatorSearch.trim().toLowerCase().replace(/^@+/, "");
    if (!q) return initialCreators;
    return initialCreators.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.normalizedHandle.includes(q) ||
        c.handle.toLowerCase().includes(q) ||
        (c.niche?.toLowerCase().includes(q) ?? false) ||
        (c.location?.toLowerCase().includes(q) ?? false)
    );
  }, [initialCreators, creatorSearch]);

  const selectedCreator = React.useMemo(() => {
    if (initialCreators.length === 0) return null;
    return (
      initialCreators.find((c) => c.influencerId === selectedInfluencerId) ??
      initialCreators[0] ??
      null
    );
  }, [initialCreators, selectedInfluencerId]);

  const effectiveCampaignId =
    selectedCampaignId &&
    initialCampaigns.some((c) => c.id === selectedCampaignId)
      ? selectedCampaignId
      : (selectedCreator?.campaignId ?? "");

  const isBrandTransitioning =
    Boolean(activeBrand?.id) && loadedBrandId !== activeBrand?.id;

  const creatorGenerationHistory = React.useMemo(() => {
    if (!selectedCreator) return [];
    return effectiveGenerations.filter(
      (g) => g.outreachRecordId === selectedCreator.outreachRecordId
    );
  }, [effectiveGenerations, selectedCreator]);

  const handleSelectBrand = (brandId: string) => {
    setError(null);
    setFeedback(null);
    setActiveGeneration(null);
    setEditorText("");
    setSelectedCampaignId("");
    selectBrand(brandId);
  };

  const handleSelectCreator = (influencerId: string) => {
    setSelectedInfluencerId(influencerId);
    setError(null);
    setFeedback(null);
    setActiveGeneration(null);
    setEditorText("");

    const nextCreator = initialCreators.find(
      (c) => c.influencerId === influencerId
    );
    if (nextCreator) {
      setMessageType(
        nextCreator.messageCount === 0 ? "initial_outreach" : "follow_up"
      );
    }
  };

  const runGeneration = (toneOverride?: AiMessageTone) => {
    if (!activeBrand || !selectedCreator) {
      setError("Select an active brand workspace and influencer first.");
      return;
    }

    const targetTone = toneOverride ?? tone;
    if (toneOverride) {
      setTone(toneOverride);
    }

    setError(null);
    setFeedback(null);

    startGenerateTransition(async () => {
      const res = await generateAiOutreachAction({
        brandId: activeBrand.id,
        influencerId: selectedCreator.influencerId,
        campaignId: effectiveCampaignId || null,
        messageType,
        tone: targetTone,
        provider: "auto",
        additionalFocus,
        customMessage: customMessage.trim() || null,
      });

      if (!res.success || !res.generation) {
        setError(sanitizeStudioError(res.error));
        return;
      }

      setActiveGeneration(res.generation);
      setEditorText(
        res.generation.structuredOutput?.message ?? res.generation.rawOutput
      );
      setLocalGenerations((prev) => [res.generation!, ...prev]);
      setFeedback(
        customMessage.trim()
          ? `Generated a personalized ${formatToneLabel(targetTone).toLowerCase()} draft tailored from your custom reference message.`
          : `Generated a personalized ${formatToneLabel(targetTone).toLowerCase()} outreach draft.`
      );
      router.refresh();
    });
  };

  const handleSaveAsDraft = () => {
    if (!selectedCreator) return;
    if (!editorText.trim()) {
      setError("Generated message editor cannot be empty when saving a draft.");
      return;
    }

    setError(null);
    setFeedback(null);

    startSaveTransition(async () => {
      const res = await createOutreachDraftAction(
        selectedCreator.outreachRecordId,
        {
          messageType:
            activeGeneration?.structuredOutput?.messageType ?? messageType,
          body: editorText,
          aiGenerationId: activeGeneration?.id ?? null,
          markDraftReadyIfNotContacted: true,
        }
      );

      if (!res.success) {
        setError(res.error || "Failed to save draft to Outreach Tracking.");
        return;
      }

      setFeedback(
        "Saved as a draft in Outreach Tracking. Open Outreach Tracking whenever you are ready to approve and send."
      );
      router.refresh();
    });
  };

  const handleLoadHistoryItem = (gen: AiGenerationHistoryRecord) => {
    setActiveGeneration(gen);
    setEditorText(gen.structuredOutput?.message ?? gen.rawOutput);
    if (gen.structuredOutput?.tone) {
      setTone(gen.structuredOutput.tone);
    }
    if (gen.structuredOutput?.messageType) {
      setMessageType(gen.structuredOutput.messageType);
    }
    setError(null);
    setFeedback("Loaded previous draft into editor.");
  };

  const handleCopyEditor = async () => {
    try {
      await navigator.clipboard.writeText(editorText);
      setCopiedEditor(true);
      setTimeout(() => setCopiedEditor(false), 2500);
    } catch {
      setError("Clipboard access was blocked by the browser.");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
              AI Message Studio
            </h1>
            {activeBrand && (
              <Badge variant="default" className="text-[11px] font-semibold">
                {activeBrand.name}
              </Badge>
            )}
            {(isWorkspaceUpdating || isBrandTransitioning) && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin text-foreground" />
                <span>Switching workspace…</span>
              </span>
            )}
          </div>
          <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
            Draft personalized Instagram DMs tailored to your brand workspace, creator profile, and optional custom reference messages.
          </p>
        </div>

        <Link href="/outreach">
          <Button variant="outline" size="sm" className="gap-1.5 text-xs h-8">
            <span>Open Outreach Tracking</span>
            <ArrowRight className="size-3.5" />
          </Button>
        </Link>
      </div>

      {/* Privacy & Availability Notices */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-start gap-2.5 rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground shadow-xs">
          <Shield className="size-4 text-foreground shrink-0 mt-0.5" />
          <span>
            <strong className="text-foreground">Privacy Protection:</strong>{" "}
            Personal contact details and internal notes are excluded from drafting requests. Saved drafts are never automatically sent on Instagram.
          </span>
        </div>

        {!isAssistantAvailable && (
          <div className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>
              AI drafting is not configured for this environment yet. Contact your administrator to enable message generation.
            </span>
          </div>
        )}
      </div>

      {initialError ? (
        <Card className="border-destructive/40 bg-destructive/5 shadow-xs">
          <CardContent className="p-6 flex items-start gap-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>{initialError}</span>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Parameters & Context */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="p-5 pb-3 border-b border-border/60">
                <CardTitle className="text-sm font-semibold">
                  1. Message Context &amp; Style
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Choose a brand, creator, optional custom reference DM, and tone
                </CardDescription>
              </CardHeader>

              <CardContent className="p-5 flex flex-col gap-4 text-xs">
                {/* Brand Selector */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="ai-brand-select"
                    className="font-semibold text-foreground"
                  >
                    Brand Workspace
                  </label>
                  <select
                    id="ai-brand-select"
                    value={activeBrand?.id ?? ""}
                    disabled={isWorkspaceUpdating || isGenerating}
                    onChange={(e) => handleSelectBrand(e.target.value)}
                    className="rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground"
                  >
                    {brands.map((brand) => (
                      <option key={brand.id} value={brand.id}>
                        {brand.name}
                        {brand.industry ? ` (${brand.industry})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Influencer Search & Selector */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="ai-creator-search"
                    className="font-semibold text-foreground"
                  >
                    Target Influencer ({filteredCreators.length} in{" "}
                    {activeBrand?.name ?? "brand"})
                  </label>

                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                    <input
                      id="ai-creator-search"
                      type="text"
                      value={creatorSearch}
                      onChange={(e) => setCreatorSearch(e.target.value)}
                      placeholder="Filter creators by name, @handle, or niche..."
                      className="w-full rounded-lg border border-input bg-muted/30 py-1.5 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground"
                    />
                  </div>

                  {initialCreators.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border p-3 text-center text-muted-foreground flex flex-col items-center gap-2">
                      <Users className="size-4" />
                      <span>
                        No creators associated with {activeBrand?.name ?? "this brand"} yet.
                      </span>
                      <Link
                        href="/influencers"
                        className="font-semibold text-foreground underline"
                      >
                        Associate creators in Influencers
                      </Link>
                    </div>
                  ) : (
                    <select
                      value={selectedCreator?.influencerId ?? ""}
                      disabled={isGenerating || filteredCreators.length === 0}
                      onChange={(e) => handleSelectCreator(e.target.value)}
                      aria-label="Select creator"
                      className="rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground"
                    >
                      {filteredCreators.length === 0 ? (
                        <option value="">No creators match filter</option>
                      ) : (
                        filteredCreators.map((c) => (
                          <option key={c.influencerId} value={c.influencerId}>
                            {c.name} ({c.handle})
                            {c.niche ? ` · ${c.niche}` : ""}
                          </option>
                        ))
                      )}
                    </select>
                  )}

                  {selectedCreator && (
                    <div className="rounded-lg border border-border bg-muted/20 p-3 flex flex-col gap-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <a
                          href={selectedCreator.profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono font-medium text-foreground hover:underline"
                        >
                          <Camera className="size-3 text-foreground" />
                          <span>{selectedCreator.handle}</span>
                          <ExternalLink className="size-2.5" />
                        </a>
                        <div className="flex items-center gap-1.5">
                          <OutreachStatusBadge
                            status={selectedCreator.outreachStatus}
                          />
                          {selectedCreator.fitScore !== null && (
                            <Badge
                              variant="secondary"
                              className="text-[10px] font-mono"
                            >
                              Fit {selectedCreator.fitScore}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1 text-muted-foreground">
                        <span>
                          Niche:{" "}
                          <strong className="text-foreground">
                            {selectedCreator.niche || "Not recorded"}
                          </strong>
                        </span>
                        <span>
                          Location:{" "}
                          <strong className="text-foreground">
                            {selectedCreator.location || "Not recorded"}
                          </strong>
                        </span>
                        <span>
                          Followers:{" "}
                          <strong className="text-foreground font-mono">
                            {formatNumber(selectedCreator.followerCount)}
                          </strong>
                        </span>
                        <span>
                          Eng. Rate:{" "}
                          <strong className="text-foreground font-mono">
                            {formatNumber(selectedCreator.engagementRate, "%")}
                          </strong>
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Optional Campaign */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="ai-campaign-select"
                    className="font-semibold text-foreground"
                  >
                    Campaign (Optional)
                  </label>
                  <select
                    id="ai-campaign-select"
                    value={effectiveCampaignId}
                    disabled={isGenerating}
                    onChange={(e) => setSelectedCampaignId(e.target.value)}
                    className="rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground"
                  >
                    <option value="">
                      No Campaign (Standalone Brand Outreach)
                    </option>
                    {initialCampaigns.map((camp) => (
                      <option key={camp.id} value={camp.id}>
                        {camp.name} ({camp.status})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Message Type */}
                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold text-foreground">
                    Message Type
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: "initial_outreach", label: "Initial Outreach" },
                        { id: "follow_up", label: "Follow-up" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isGenerating}
                        onClick={() => setMessageType(opt.id)}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                          messageType === opt.id
                            ? "border-foreground bg-primary text-primary-foreground shadow-2xs"
                            : "border-border bg-muted/20 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tone Selector */}
                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold text-foreground">
                    Tone &amp; Positioning
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {AI_TONE_OPTIONS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        disabled={isGenerating}
                        onClick={() => setTone(t.id)}
                        title={t.description}
                        className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                          tone === t.id
                            ? "border-foreground bg-primary text-primary-foreground shadow-2xs"
                            : "border-border bg-muted/20 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Reference Message */}
                <div className="flex flex-col gap-1.5 pt-1 border-t border-border/60">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="ai-custom-message"
                      className="font-semibold text-foreground inline-flex items-center gap-1.5"
                    >
                      <MessageSquareQuote className="size-3.5 text-foreground" />
                      <span>Custom Reference Message (Optional)</span>
                    </label>
                    {customMessage.trim() && (
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => setCustomMessage("")}
                        className="text-[11px] font-medium text-muted-foreground hover:text-foreground underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <textarea
                    id="ai-custom-message"
                    rows={4}
                    maxLength={2000}
                    value={customMessage}
                    disabled={isGenerating}
                    onChange={(e) => setCustomMessage(e.target.value)}
                    placeholder="Paste a ready-made Instagram DM or template here. AI will use it as context/reference to create tailored drafts for this creator."
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground resize-y focus:outline-none focus:ring-2 focus:ring-ring/40"
                  />
                  <span className="text-[11px] text-muted-foreground">
                    Leave empty to generate from scratch using brand and creator context, or paste your own DM to adapt and refine it.
                  </span>
                </div>

                {/* Optional Focus / Deliverable */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="ai-focus"
                    className="font-semibold text-foreground"
                  >
                    Optional Deliverable / Focus Note
                  </label>
                  <input
                    id="ai-focus"
                    type="text"
                    value={additionalFocus}
                    disabled={isGenerating}
                    onChange={(e) => setAdditionalFocus(e.target.value)}
                    placeholder="e.g., Gifting capsule launch + 1 Reel (leave blank if none)"
                    className="rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground"
                  />
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={
                    isGenerating ||
                    !selectedCreator ||
                    !isAssistantAvailable
                  }
                  onClick={() => runGeneration()}
                  className="w-full gap-1.5 text-xs h-9 mt-1 font-semibold"
                >
                  {isGenerating ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="size-3.5" />
                  )}
                  <span>
                    {isGenerating
                      ? "Generating Personalized Draft..."
                      : customMessage.trim()
                      ? "Generate Drafts Using Custom Message"
                      : "Generate Personalized Message"}
                  </span>
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Editable Canvas & Generation History */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {feedback && (
              <div className="flex items-start gap-2 rounded-xl border border-foreground/20 bg-accent p-3.5 text-xs text-foreground font-medium">
                <Check className="size-4 shrink-0 mt-0.5" />
                <span>{feedback}</span>
              </div>
            )}

            {/* 2. Editable Message Canvas */}
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="p-5 pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-sm font-semibold">
                    2. Message Editor
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground">
                    Edit your generated or custom message before copying or saving to Outreach
                  </CardDescription>
                </div>

                {activeGeneration ? (
                  <Badge variant="default" className="text-[11px] font-semibold">
                    {formatToneLabel(activeGeneration.structuredOutput?.tone)}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[11px]">
                    Ready
                  </Badge>
                )}
              </CardHeader>

              <CardContent className="p-5 flex flex-col gap-4 text-xs">
                <textarea
                  rows={9}
                  value={editorText}
                  disabled={isGenerating || isSavingDraft}
                  onChange={(e) => setEditorText(e.target.value)}
                  placeholder={
                    selectedCreator
                      ? `Generate a personalized Instagram DM for ${selectedCreator.name}, or type/edit your message directly here.`
                      : "Select a brand and influencer to begin drafting."
                  }
                  className="w-full rounded-xl border border-input bg-muted/15 p-3.5 text-xs text-foreground leading-relaxed placeholder:text-muted-foreground resize-y focus:outline-none focus:ring-2 focus:ring-ring/40"
                />

                {activeGeneration?.structuredOutput && (
                  <div className="rounded-xl border border-border bg-muted/20 p-3.5 flex flex-col gap-2 text-[11px]">
                    <div>
                      <span className="font-semibold text-foreground">
                        Relevance Angle:{" "}
                      </span>
                      <span className="text-muted-foreground">
                        {activeGeneration.structuredOutput.relevanceAngle}
                      </span>
                    </div>
                    {activeGeneration.structuredOutput.factsUsed.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground">
                          Context Used:
                        </span>
                        {activeGeneration.structuredOutput.factsUsed.map(
                          (fact, idx) => (
                            <Badge
                              key={idx}
                              variant="outline"
                              className="text-[10px]"
                            >
                              {fact}
                            </Badge>
                          )
                        )}
                      </div>
                    )}
                    {activeGeneration.structuredOutput.cautions.length > 0 && (
                      <div className="text-foreground/80">
                        <span className="font-semibold">Notes: </span>
                        {activeGeneration.structuredOutput.cautions.join(" · ")}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {AI_TONE_OPTIONS.map((t) => (
                      <Button
                        key={t.id}
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={
                          isGenerating ||
                          !selectedCreator ||
                          !isAssistantAvailable
                        }
                        onClick={() => runGeneration(t.id)}
                        className="text-[11px] gap-1"
                      >
                        <RefreshCw className="size-3" />
                        <span>Regenerate ({t.id})</span>
                      </Button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {editorText.trim() && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={isGenerating}
                        onClick={() => {
                          setCustomMessage(editorText);
                          setFeedback("Copied editor text into Custom Reference Message to generate variations.");
                        }}
                        className="text-xs gap-1"
                      >
                        <MessageSquareQuote className="size-3" />
                        <span>Use as Reference</span>
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={!editorText.trim()}
                      onClick={handleCopyEditor}
                      className="text-xs gap-1"
                    >
                      {copiedEditor ? (
                        <>
                          <Check className="size-3 text-foreground" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3" />
                          <span>Copy Text</span>
                        </>
                      )}
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        isSavingDraft ||
                        isGenerating ||
                        !selectedCreator ||
                        !editorText.trim()
                      }
                      onClick={handleSaveAsDraft}
                      className="h-8 text-xs font-semibold gap-1.5"
                    >
                      {isSavingDraft ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Save className="size-3.5" />
                      )}
                      <span>Save Draft to Outreach</span>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 3. Previous Draft History */}
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="p-5 pb-3 border-b border-border/60 flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                  <History className="size-4 text-foreground" />
                  <div>
                    <CardTitle className="text-sm font-semibold">
                      Generated Draft History ({creatorGenerationHistory.length})
                    </CardTitle>
                    <CardDescription className="text-xs text-muted-foreground">
                      Previous AI drafts created for this creator and brand
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-5 flex flex-col gap-2.5 text-xs">
                {creatorGenerationHistory.length === 0 ? (
                  <p className="text-muted-foreground">
                    No generated drafts recorded yet for{" "}
                    {selectedCreator?.name ?? "this creator"} in{" "}
                    {activeBrand?.name ?? "this brand"}.
                  </p>
                ) : (
                  creatorGenerationHistory.map((gen) => (
                    <div
                      key={gen.id}
                      className="rounded-lg border border-border bg-muted/15 p-3 flex flex-col gap-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary" className="text-[10px]">
                            {formatMessageTypeLabel(
                              gen.structuredOutput?.messageType
                            )}
                          </Badge>
                          {gen.structuredOutput?.tone && (
                            <Badge variant="outline" className="text-[10px]">
                              {formatToneLabel(gen.structuredOutput.tone)}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-muted-foreground">
                            {formatTimestamp(gen.createdAt)}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => handleLoadHistoryItem(gen)}
                            className="text-[11px]"
                          >
                            Load in Editor
                          </Button>
                        </div>
                      </div>
                      <p className="text-[11px] text-muted-foreground line-clamp-2">
                        {gen.structuredOutput?.message ?? gen.rawOutput}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
