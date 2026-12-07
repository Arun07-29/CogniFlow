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
  ShieldCheck,
  Send,
  Lock,
  Search,
  Info,
  History,
  Cpu,
  ArrowRight,
  AlertTriangle,
  Shield,
  Users,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/layout/workspace-provider";
import { AI_TONE_OPTIONS } from "@/lib/ai/prompt-builder";
import {
  fetchAiCreatorMessagesAction,
  generateAiOutreachAction,
} from "@/lib/actions/ai-studio";
import {
  approveOutreachMessageAction,
  createOutreachDraftAction,
  recordManuallySentMessageAction,
  updateOutreachDraftAction,
} from "@/lib/actions/outreach";
import {
  MessageStateBadge,
  OutreachStatusBadge,
} from "../outreach/outreach-status-badge";
import type {
  AiGenerationHistoryRecord,
  AiMessageTone,
  AiProviderAvailability,
  AiProviderId,
  AiProviderSelection,
  AiStudioCreatorOption,
  OutreachCampaignSummary,
  OutreachMessageRecord,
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

function formatFallbackReason(reason: string | null | undefined): string {
  switch (reason) {
    case "rate_limited":
      return "HTTP 429 rate limit / quota reached";
    case "provider_5xx":
      return "temporary 5xx service error";
    case "network_or_timeout":
      return "network failure or timeout";
    case "missing_api_key":
      return "GEMINI_API_KEY not configured";
    default:
      return "primary provider unavailable";
  }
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

  const geminiMeta = React.useMemo(
    () => providerAvailability.find((p) => p.provider === "gemini"),
    [providerAvailability]
  );
  const groqMeta = React.useMemo(
    () => providerAvailability.find((p) => p.provider === "groq"),
    [providerAvailability]
  );
  const ollamaMeta = React.useMemo(
    () => providerAvailability.find((p) => p.provider === "ollama"),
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
  const [providerSelection, setProviderSelection] =
    React.useState<AiProviderSelection>("auto");

  const activeProviderMeta = React.useMemo(() => {
    const targetId: AiProviderId =
      providerSelection === "auto" ? "gemini" : providerSelection;
    return (
      providerAvailability.find((p) => p.provider === targetId) ??
      providerAvailability[0]
    );
  }, [providerAvailability, providerSelection]);

  const [model, setModel] = React.useState<string>(
    geminiMeta?.defaultModel ?? "gemini-3.1-flash-lite"
  );
  const [additionalFocus, setAdditionalFocus] = React.useState("");

  // Active editor state (editable before saving draft)
  const [activeGeneration, setActiveGeneration] =
    React.useState<AiGenerationHistoryRecord | null>(null);
  const [editorText, setEditorText] = React.useState("");
  const [localGenerations, setLocalGenerations] =
    React.useState<AiGenerationHistoryRecord[]>(initialGenerations);

  // Outreach messages for the selected creator
  const [creatorMessages, setCreatorMessages] = React.useState<
    OutreachMessageRecord[]
  >([]);
  const [draftEdits, setDraftEdits] = React.useState<Record<string, string>>(
    {}
  );
  const [sendCopyEdits, setSendCopyEdits] = React.useState<
    Record<string, string>
  >({});
  const [openSendId, setOpenSendId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const [isGenerating, startGenerateTransition] = React.useTransition();
  const [isSavingDraft, startSaveTransition] = React.useTransition();
  const [isLifecycleBusy, startLifecycleTransition] = React.useTransition();
  const [isLoadingMessages, setIsLoadingMessages] = React.useState(false);

  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  // Sync generation list when server refreshes (without useEffect setState)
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

  const effectiveModel =
    activeProviderMeta?.models.some((m) => m.id === model)
      ? model
      : (activeProviderMeta?.defaultModel ?? "");

  const isBrandTransitioning =
    Boolean(activeBrand?.id) && loadedBrandId !== activeBrand?.id;

  const creatorGenerationHistory = React.useMemo(() => {
    if (!selectedCreator) return [];
    return effectiveGenerations.filter(
      (g) => g.outreachRecordId === selectedCreator.outreachRecordId
    );
  }, [effectiveGenerations, selectedCreator]);

  const loadMessagesForRecord = React.useCallback(
    async (outreachRecordId: string) => {
      const res = await fetchAiCreatorMessagesAction(outreachRecordId);
      if (!res.success) {
        setError(res.error || "Unable to load outreach messages.");
        return;
      }
      setCreatorMessages(res.messages);
      setDraftEdits(() => {
        const next: Record<string, string> = {};
        for (const msg of res.messages) {
          if (msg.status === "draft") next[msg.id] = msg.body;
        }
        return next;
      });
      setSendCopyEdits(() => {
        const next: Record<string, string> = {};
        for (const msg of res.messages) {
          if (msg.status === "approved") next[msg.id] = msg.body;
        }
        return next;
      });
    },
    []
  );

  // Initial load for the first creator on mount
  React.useEffect(() => {
    if (!selectedCreator) return;
    let cancelled = false;
    fetchAiCreatorMessagesAction(selectedCreator.outreachRecordId).then((res) => {
      if (cancelled) return;
      if (res.success) {
        setCreatorMessages(res.messages);
        const drafts: Record<string, string> = {};
        const sends: Record<string, string> = {};
        for (const msg of res.messages) {
          if (msg.status === "draft") drafts[msg.id] = msg.body;
          if (msg.status === "approved") sends[msg.id] = msg.body;
        }
        setDraftEdits(drafts);
        setSendCopyEdits(sends);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedCreator]);

  const handleSelectBrand = (brandId: string) => {
    setError(null);
    setFeedback(null);
    setActiveGeneration(null);
    setEditorText("");
    setSelectedCampaignId("");
    setCreatorMessages([]);
    selectBrand(brandId);
  };

  const handleSelectCreator = (influencerId: string) => {
    setSelectedInfluencerId(influencerId);
    setError(null);
    setFeedback(null);
    setActiveGeneration(null);
    setEditorText("");
    setOpenSendId(null);

    const nextCreator = initialCreators.find(
      (c) => c.influencerId === influencerId
    );
    if (nextCreator) {
      setMessageType(
        nextCreator.messageCount === 0 ? "initial_outreach" : "follow_up"
      );
      setIsLoadingMessages(true);
      loadMessagesForRecord(nextCreator.outreachRecordId).finally(() =>
        setIsLoadingMessages(false)
      );
    }
  };

  const handleProviderSelectionChange = (nextSelection: AiProviderSelection) => {
    setProviderSelection(nextSelection);
    const lookupId: AiProviderId =
      nextSelection === "auto" ? "gemini" : nextSelection;
    const meta = providerAvailability.find((p) => p.provider === lookupId);
    if (meta) {
      setModel(meta.defaultModel);
    }
  };

  const isAutoMode = providerSelection === "auto";
  const isAutoConfigured = Boolean(
    geminiMeta?.isConfigured || groqMeta?.isConfigured
  );
  const canGenerateCurrentSelection = isAutoMode
    ? isAutoConfigured
    : Boolean(activeProviderMeta?.isConfigured && !activeProviderMeta?.unavailableReason);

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
        provider: providerSelection,
        model: effectiveModel,
        additionalFocus,
      });

      if (!res.success || !res.generation) {
        setError(res.error || "AI generation failed.");
        return;
      }

      setActiveGeneration(res.generation);
      setEditorText(
        res.generation.structuredOutput?.message ?? res.generation.rawOutput
      );
      setLocalGenerations((prev) => [res.generation!, ...prev]);
      setFeedback(
        res.generation.fallbackUsed
          ? `Generated via automatic Groq fallback (${res.generation.model}) and logged under groq in ai_generations.`
          : `Personalized draft generated via ${res.generation.provider} (${res.generation.model}) and saved to ai_generations.`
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
        setError(res.error || "Failed to save draft to outreach_messages.");
        return;
      }

      setFeedback(
        "Saved to Outreach as a draft linked to this AI generation. Review and approve below when ready to copy."
      );
      await loadMessagesForRecord(selectedCreator.outreachRecordId);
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
    setFeedback("Loaded historical generation into editor.");
  };

  const handleSaveExistingDraft = (messageId: string) => {
    if (!selectedCreator) return;
    setError(null);
    setFeedback(null);

    startLifecycleTransition(async () => {
      const res = await updateOutreachDraftAction(
        messageId,
        draftEdits[messageId] ?? ""
      );
      if (!res.success) {
        setError(res.error || "Unable to update draft.");
        return;
      }
      setFeedback("Outreach draft updated.");
      await loadMessagesForRecord(selectedCreator.outreachRecordId);
      router.refresh();
    });
  };

  const handleApproveDraft = (messageId: string) => {
    if (!selectedCreator) return;
    setError(null);
    setFeedback(null);

    startLifecycleTransition(async () => {
      const res = await approveOutreachMessageAction(
        messageId,
        draftEdits[messageId]
      );
      if (!res.success) {
        setError(res.error || "Unable to approve draft.");
        return;
      }
      setFeedback(
        "Draft approved and locked. Copy it to send manually on Instagram, then click Record Manually Sent."
      );
      await loadMessagesForRecord(selectedCreator.outreachRecordId);
      router.refresh();
    });
  };

  const handleRecordSent = (messageId: string) => {
    if (!selectedCreator) return;
    setError(null);
    setFeedback(null);

    startLifecycleTransition(async () => {
      const shouldUpdateRecordStatus =
        selectedCreator.outreachStatus === "not_contacted" ||
        selectedCreator.outreachStatus === "draft_ready" ||
        selectedCreator.outreachStatus === "follow_up_needed";

      const res = await recordManuallySentMessageAction(messageId, {
        sentCopy: sendCopyEdits[messageId] ?? "",
        alsoMarkRecordSent: shouldUpdateRecordStatus,
      });

      if (!res.success) {
        setError(res.error || "Unable to record sent message.");
        return;
      }
      setOpenSendId(null);
      setFeedback("Manually sent message snapshot locked in outreach_messages.");
      await loadMessagesForRecord(selectedCreator.outreachRecordId);
      router.refresh();
    });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2500);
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
              <Badge variant="default" className="text-[11px]">
                {activeBrand.name}
              </Badge>
            )}
            {(isWorkspaceUpdating || isBrandTransitioning) && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin text-primary" />
                <span>Switching workspace…</span>
              </span>
            )}
          </div>
          <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
            Grounded Instagram outreach drafting powered by real brand voice,
            creator CRM facts, and human-approved dispatch.
          </p>
        </div>

        <Link href="/outreach">
          <Button variant="outline" size="sm" className="gap-1.5 text-xs h-8">
            <span>Open Outreach Pipeline</span>
            <ArrowRight className="size-3.5" />
          </Button>
        </Link>
      </div>

      {/* Provider Availability, Privacy Notice, & Manual Workflow Notices */}
      <div className="flex flex-col gap-2.5">
        {/* Routing & Availability Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-xl border border-border/80 bg-card px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
            <div className="min-w-0">
              <div className="font-semibold text-foreground truncate">
                Primary: Google Gemini
              </div>
              <div className="text-[11px] text-muted-foreground font-mono truncate">
                {geminiMeta?.defaultModel ?? "gemini-3.1-flash-lite"}
              </div>
            </div>
            <Badge
              variant={geminiMeta?.isConfigured ? "default" : "outline"}
              className="text-[10px] shrink-0"
            >
              {geminiMeta?.isConfigured ? "Configured" : "Key Missing"}
            </Badge>
          </div>

          <div className="rounded-xl border border-border/80 bg-card px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
            <div className="min-w-0">
              <div className="font-semibold text-foreground truncate">
                Auto Fallback: Groq
              </div>
              <div className="text-[11px] text-muted-foreground font-mono truncate">
                {groqMeta?.defaultModel ?? "openai/gpt-oss-120b"}
              </div>
            </div>
            <Badge
              variant={groqMeta?.isConfigured ? "secondary" : "outline"}
              className="text-[10px] shrink-0"
            >
              {groqMeta?.isConfigured ? "Configured" : "Key Missing"}
            </Badge>
          </div>

          <div className="rounded-xl border border-border/80 bg-card px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
            <div className="min-w-0">
              <div className="font-semibold text-foreground truncate">
                Local Optional: Ollama Gemma 4
              </div>
              <div className="text-[11px] text-muted-foreground font-mono truncate">
                {ollamaMeta?.defaultModel ?? "gemma4:latest"}
              </div>
            </div>
            <Badge variant="outline" className="text-[10px] shrink-0">
              {ollamaMeta?.isConfigured && !ollamaMeta?.unavailableReason
                ? "Local Dev Ready"
                : "Local Only"}
            </Badge>
          </div>
        </div>

        {/* Privacy Notice (Gemini Free Tier & External Providers) */}
        <div className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-card px-4 py-3 text-xs text-muted-foreground shadow-xs">
          <Shield className="size-4 text-primary shrink-0 mt-0.5" />
          <span>
            <strong className="text-foreground">External AI Privacy Notice:</strong>{" "}
            Generation requests are sent server-side to external AI providers (Google
            Gemini primary, Groq automatic fallback). Accounting for Google free-tier
            data terms, CogniFlow excludes emails, phone numbers, credentials, internal
            agency notes, and confidential records — sending only minimal brand &amp;
            public creator context.
          </span>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-card px-4 py-3 text-xs text-muted-foreground shadow-xs">
          <Info className="size-4 text-primary shrink-0 mt-0.5" />
          <span>
            <strong className="text-foreground">Human-in-the-Loop Guarantee:</strong>{" "}
            Generating or saving a draft never approves or sends an Instagram DM.
          </span>
        </div>

        {isAutoMode && !isAutoConfigured && (
          <div className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>
              <strong>Neither Gemini nor Groq is configured:</strong> Add{" "}
              <code className="font-mono font-semibold">GEMINI_API_KEY</code>{" "}
              (primary) and/or{" "}
              <code className="font-mono font-semibold">GROQ_API_KEY</code>{" "}
              (automatic fallback) to your server environment variables (e.g.{" "}
              <code className="font-mono">.env.local</code> or Vercel Environment
              Variables) and restart/redeploy.
            </span>
          </div>
        )}

        {!isAutoMode &&
          activeProviderMeta &&
          (!activeProviderMeta.isConfigured ||
            Boolean(activeProviderMeta.unavailableReason)) && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>
                <strong>{activeProviderMeta.label} unavailable:</strong>{" "}
                {activeProviderMeta.unavailableReason || (
                  <>
                    Set{" "}
                    <code className="font-mono font-semibold">
                      {activeProviderMeta.envVarName}
                    </code>{" "}
                    in server environment variables.
                  </>
                )}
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
            <Card className="border-border/80 bg-card shadow-xs">
              <CardHeader className="p-5 pb-3 border-b border-border/50">
                <CardTitle className="text-sm font-semibold">
                  1. Context & Generation Parameters
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Select a brand workspace, creator, optional campaign, and tone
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
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    {brands.map((brand) => (
                      <option key={brand.id} value={brand.id}>
                        {brand.name}
                        {brand.industry ? ` (${brand.industry})` : ""}
                      </option>
                    ))}
                  </select>
                  {activeBrand && (
                    <div className="rounded-lg bg-muted/30 p-2.5 text-[11px] text-muted-foreground flex flex-col gap-1 border border-border/50">
                      <div>
                        <strong className="text-foreground">Voice:</strong>{" "}
                        {activeBrand.voiceGuidelines ||
                          "No voice guidelines configured yet"}
                      </div>
                      <div>
                        <strong className="text-foreground">Terms:</strong>{" "}
                        {activeBrand.collaborationTerms ||
                          "No collaboration terms configured yet"}
                      </div>
                    </div>
                  )}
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
                      className="w-full rounded-lg border border-border bg-muted/40 py-1.5 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground"
                    />
                  </div>

                  {initialCreators.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border p-3 text-center text-muted-foreground flex flex-col items-center gap-2">
                      <Users className="size-4" />
                      <span>
                        No creators associated with {activeBrand?.name ?? "this brand"} yet.
                      </span>
                      <Link href="/influencers" className="text-primary underline">
                        Associate creators in Influencers
                      </Link>
                    </div>
                  ) : (
                    <select
                      value={selectedCreator?.influencerId ?? ""}
                      disabled={isGenerating || filteredCreators.length === 0}
                      onChange={(e) => handleSelectCreator(e.target.value)}
                      aria-label="Select creator"
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                    >
                      {filteredCreators.length === 0 ? (
                        <option value="">No creators match search</option>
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
                    <div className="rounded-lg border border-border/60 bg-muted/20 p-3 flex flex-col gap-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <a
                          href={selectedCreator.profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono font-medium text-foreground hover:text-primary"
                        >
                          <Camera className="size-3 text-pink-500" />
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
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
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
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                          messageType === opt.id
                            ? "border-primary bg-primary/10 text-primary"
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
                    Tone & Positioning
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {AI_TONE_OPTIONS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        disabled={isGenerating}
                        onClick={() => setTone(t.id)}
                        title={t.description}
                        className={`rounded-lg border px-2.5 py-2 text-[11px] font-medium transition-colors ${
                          tone === t.id
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-muted/20 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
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
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground"
                  />
                </div>

                {/* Provider & Model */}
                <div className="flex flex-col gap-2 pt-1 border-t border-border/50">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="ai-provider-select"
                        className="text-[11px] font-semibold text-foreground"
                      >
                        AI Routing / Provider
                      </label>
                      <select
                        id="ai-provider-select"
                        value={providerSelection}
                        disabled={isGenerating}
                        onChange={(e) =>
                          handleProviderSelectionChange(
                            e.target.value as AiProviderSelection
                          )
                        }
                        className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                      >
                        <option value="auto">
                          Auto: Gemini → Groq Fallback
                        </option>
                        {providerAvailability.map((p) => (
                          <option
                            key={p.provider}
                            value={p.provider}
                            disabled={Boolean(p.unavailableReason)}
                          >
                            {p.label}{" "}
                            {p.unavailableReason
                              ? "(Disabled on Vercel)"
                              : p.isConfigured
                              ? "(Ready)"
                              : "(Key Missing)"}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="ai-model-select"
                        className="text-[11px] font-semibold text-foreground"
                      >
                        {isAutoMode ? "Primary Gemini Model" : "Model"}
                      </label>
                      <select
                        id="ai-model-select"
                        value={effectiveModel}
                        disabled={isGenerating}
                        onChange={(e) => setModel(e.target.value)}
                        className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                      >
                        {(activeProviderMeta?.models ?? []).map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {isAutoMode && (
                    <span className="text-[11px] text-muted-foreground">
                      Attempts Google Gemini first; falls back automatically to
                      Groq (<code className="font-mono">{groqMeta?.defaultModel ?? "openai/gpt-oss-120b"}</code>) on missing Gemini key, 429, 5xx, or timeout.
                    </span>
                  )}
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={
                    isGenerating ||
                    !selectedCreator ||
                    !canGenerateCurrentSelection
                  }
                  onClick={() => runGeneration()}
                  className="w-full gap-1.5 text-xs h-9 mt-1"
                >
                  {isGenerating ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="size-3.5" />
                  )}
                  <span>
                    {isGenerating
                      ? "Generating Personalized Draft..."
                      : "Generate Personalized Message"}
                  </span>
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Editable Canvas, Draft Lifecycle, & Provenance History */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {feedback && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-300">
                <Check className="size-4 shrink-0 mt-0.5" />
                <span>{feedback}</span>
              </div>
            )}

            {/* 2. Editable Generated Message Canvas */}
            <Card className="border-border/80 bg-card shadow-xs">
              <CardHeader className="p-5 pb-3 border-b border-border/50 flex flex-row items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-sm font-semibold">
                    2. Generated Pitch Editor
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground">
                    Edit generated text freely before saving as an Outreach draft
                  </CardDescription>
                </div>

                {activeGeneration ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="text-[10px] font-mono">
                      <Cpu className="size-3 mr-1" />
                      Used: {activeGeneration.provider} / {activeGeneration.model}
                    </Badge>
                    {activeGeneration.fallbackUsed && (
                      <Badge
                        variant="outline"
                        className="text-[10px] border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      >
                        Fallback from {activeGeneration.fallbackFromProvider ?? "gemini"}
                      </Badge>
                    )}
                    <Badge variant="secondary" className="text-[10px] font-mono">
                      {activeGeneration.promptVersion}
                    </Badge>
                  </div>
                ) : (
                  <Badge variant="outline" className="text-[10px]">
                    Ready to Generate
                  </Badge>
                )}
              </CardHeader>

              <CardContent className="p-5 flex flex-col gap-4 text-xs">
                {activeGeneration?.fallbackUsed && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>Automatic Groq Fallback Used:</strong>{" "}
                      Google Gemini was unavailable (
                      {formatFallbackReason(activeGeneration.fallbackReason)}).
                      This response was generated by{" "}
                      <code className="font-mono">
                        {activeGeneration.provider} / {activeGeneration.model}
                      </code>{" "}
                      and provenance was recorded accordingly.
                    </span>
                  </div>
                )}
                <textarea
                  rows={8}
                  value={editorText}
                  disabled={isGenerating || isSavingDraft}
                  onChange={(e) => setEditorText(e.target.value)}
                  placeholder={
                    selectedCreator
                      ? `Click "Generate Personalized Message" to craft a grounded Instagram DM for ${selectedCreator.name}, or write a custom draft here.`
                      : "Select a brand and influencer to begin drafting."
                  }
                  className="w-full rounded-xl border border-border bg-muted/20 p-3.5 text-xs text-foreground leading-relaxed placeholder:text-muted-foreground resize-y focus:outline-none focus:ring-2 focus:ring-primary/30"
                />

                {activeGeneration?.structuredOutput && (
                  <div className="rounded-xl border border-border/70 bg-muted/15 p-3.5 flex flex-col gap-2 text-[11px]">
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
                          Verified Facts Used:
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
                      <div className="text-amber-700 dark:text-amber-300">
                        <span className="font-semibold">Reviewer Notes: </span>
                        {activeGeneration.structuredOutput.cautions.join(" · ")}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50">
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
                          !canGenerateCurrentSelection
                        }
                        onClick={() => runGeneration(t.id)}
                        className="text-[11px] gap-1"
                      >
                        <RefreshCw className="size-3" />
                        <span>Regenerate ({t.id})</span>
                      </Button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={!editorText.trim()}
                      onClick={() => handleCopy("editor", editorText)}
                      className="text-xs gap-1"
                    >
                      {copiedId === "editor" ? (
                        <>
                          <Check className="size-3 text-emerald-500" />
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
                      className="h-8 text-xs gap-1.5"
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

            {/* 3. Connected Outreach Message Lifecycle (Draft -> Approved -> Sent) */}
            {selectedCreator && (
              <Card className="border-border/80 bg-card shadow-xs">
                <CardHeader className="p-5 pb-3 border-b border-border/50 flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-sm font-semibold">
                      3. Outreach Drafts & Approval ({creatorMessages.length})
                    </CardTitle>
                    <CardDescription className="text-xs text-muted-foreground">
                      Saved drafts for {selectedCreator.name} — approve, copy, and
                      confirm manual Instagram dispatch
                    </CardDescription>
                  </div>
                  <OutreachStatusBadge status={selectedCreator.outreachStatus} />
                </CardHeader>

                <CardContent className="p-5 flex flex-col gap-3 text-xs">
                  {isLoadingMessages ? (
                    <div className="flex items-center gap-2 text-muted-foreground py-3">
                      <Loader2 className="size-4 animate-spin" />
                      <span>Loading creator outreach drafts…</span>
                    </div>
                  ) : creatorMessages.length === 0 ? (
                    <div className="text-muted-foreground py-2">
                      No saved outreach messages yet for this brand-creator pair.
                      Save a draft above to start the approval workflow.
                    </div>
                  ) : (
                    creatorMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-xl border border-border/80 bg-muted/15 p-3.5 flex flex-col gap-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="secondary"
                              className="text-[10px] font-mono"
                            >
                              #{msg.sequenceNumber}
                            </Badge>
                            <span className="font-semibold text-foreground">
                              {msg.messageType === "initial_outreach"
                                ? "Initial Outreach"
                                : "Follow-up"}
                            </span>
                            <MessageStateBadge status={msg.status} />
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            {formatTimestamp(
                              msg.sentAt ?? msg.approvedAt ?? msg.updatedAt
                            )}
                          </span>
                        </div>

                        {msg.status === "draft" && (
                          <>
                            <textarea
                              rows={3}
                              value={draftEdits[msg.id] ?? msg.body}
                              disabled={isLifecycleBusy}
                              onChange={(e) =>
                                setDraftEdits((prev) => ({
                                  ...prev,
                                  [msg.id]: e.target.value,
                                }))
                              }
                              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground resize-y"
                            />
                            <div className="flex justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                disabled={isLifecycleBusy}
                                onClick={() => handleSaveExistingDraft(msg.id)}
                                className="text-xs"
                              >
                                Save Edit
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                disabled={isLifecycleBusy}
                                onClick={() => handleApproveDraft(msg.id)}
                                className="text-xs gap-1"
                              >
                                <ShieldCheck className="size-3" />
                                <span>Approve Draft</span>
                              </Button>
                            </div>
                          </>
                        )}

                        {msg.status === "approved" && (
                          <>
                            <div className="rounded-lg border border-border bg-background p-3 whitespace-pre-wrap text-foreground">
                              {msg.body}
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                <Lock className="size-3" />
                                <span>Approved & locked (not sent yet)</span>
                              </span>
                              <div className="flex items-center gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="xs"
                                  onClick={() => handleCopy(msg.id, msg.body)}
                                  className="text-xs gap-1"
                                >
                                  {copiedId === msg.id ? (
                                    <>
                                      <Check className="size-3 text-emerald-500" />
                                      <span>Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="size-3" />
                                      <span>Copy Message</span>
                                    </>
                                  )}
                                </Button>
                                <Button
                                  type="button"
                                  size="xs"
                                  disabled={isLifecycleBusy}
                                  onClick={() =>
                                    setOpenSendId((prev) =>
                                      prev === msg.id ? null : msg.id
                                    )
                                  }
                                  className="text-xs gap-1"
                                >
                                  <Send className="size-3" />
                                  <span>Record Manually Sent</span>
                                </Button>
                              </div>
                            </div>

                            {openSendId === msg.id && (
                              <div className="rounded-lg border border-border bg-background p-3 flex flex-col gap-2">
                                <label className="text-[11px] font-semibold text-foreground">
                                  Confirm Exact Text Sent Manually on Instagram:
                                </label>
                                <textarea
                                  rows={3}
                                  value={sendCopyEdits[msg.id] ?? msg.body}
                                  disabled={isLifecycleBusy}
                                  onChange={(e) =>
                                    setSendCopyEdits((prev) => ({
                                      ...prev,
                                      [msg.id]: e.target.value,
                                    }))
                                  }
                                  className="w-full rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs text-foreground resize-y"
                                />
                                <div className="flex justify-end">
                                  <Button
                                    type="button"
                                    size="xs"
                                    disabled={isLifecycleBusy}
                                    onClick={() => handleRecordSent(msg.id)}
                                    className="text-xs gap-1"
                                  >
                                    {isLifecycleBusy && (
                                      <Loader2 className="size-3 animate-spin" />
                                    )}
                                    <span>Confirm & Record Sent</span>
                                  </Button>
                                </div>
                              </div>
                            )}
                          </>
                        )}

                        {msg.status === "sent" && (
                          <>
                            <div className="rounded-lg border border-emerald-500/30 bg-background p-3 whitespace-pre-wrap text-foreground">
                              {msg.sentCopy ?? msg.body}
                            </div>
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                              <Lock className="size-3" />
                              <span>Immutable sent historical record</span>
                            </span>
                          </>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            )}

            {/* 4. Immutable AI Generation Provenance History */}
            <Card className="border-border/80 bg-card shadow-xs">
              <CardHeader className="p-5 pb-3 border-b border-border/50 flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                  <History className="size-4 text-primary" />
                  <div>
                    <CardTitle className="text-sm font-semibold">
                      Generation History ({creatorGenerationHistory.length})
                    </CardTitle>
                    <CardDescription className="text-xs text-muted-foreground">
                      Immutable audit log in{" "}
                      <code className="font-mono">ai_generations</code> for this
                      creator & brand
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-5 flex flex-col gap-2.5 text-xs">
                {creatorGenerationHistory.length === 0 ? (
                  <p className="text-muted-foreground">
                    No AI generations recorded yet for{" "}
                    {selectedCreator?.name ?? "this creator"} in{" "}
                    {activeBrand?.name ?? "this brand"}.
                  </p>
                ) : (
                  creatorGenerationHistory.map((gen) => (
                    <div
                      key={gen.id}
                      className="rounded-lg border border-border/70 bg-muted/15 p-3 flex flex-col gap-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className="text-[10px] font-mono"
                          >
                            {gen.provider} / {gen.model}
                          </Badge>
                          {gen.fallbackUsed && (
                            <Badge
                              variant="outline"
                              className="text-[10px] border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            >
                              Fallback from {gen.fallbackFromProvider ?? "gemini"}
                            </Badge>
                          )}
                          <Badge
                            variant="secondary"
                            className="text-[10px] font-mono"
                          >
                            {gen.promptVersion}
                          </Badge>
                          {gen.structuredOutput?.tone && (
                            <Badge variant="outline" className="text-[10px]">
                              {gen.structuredOutput.tone}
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
