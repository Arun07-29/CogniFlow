import type {
  AiMessageTone,
  AiStructuredGenerationOutput,
  OutreachMessageType,
} from "../../types";

export const AI_PROMPT_VERSION = "v1.1-privacy-minimized";

export const AI_TONE_OPTIONS: ReadonlyArray<{
  id: AiMessageTone;
  label: string;
  description: string;
}> = [
  {
    id: "friendly",
    label: "Friendly & Natural",
    description: "Warm, conversational creator-first Instagram DM",
  },
  {
    id: "professional",
    label: "Professional & Clear",
    description: "Concise, structured, and business-focused pitch",
  },
  {
    id: "premium",
    label: "Premium & Editorial",
    description: "Elevated luxury/brand-forward positioning",
  },
] as const;

export interface GroundedBrandContext {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  websiteUrl: string | null;
  voiceGuidelines: string | null;
  collaborationTerms: string | null;
}

export interface GroundedInfluencerContext {
  id: string;
  name: string;
  handle: string;
  normalizedHandle: string;
  niche: string | null;
  location: string | null;
  followerCount: number | null;
  avgLikes: number | null;
  avgComments: number | null;
  engagementRate: number | null;
}

export interface GroundedCampaignContext {
  id: string;
  name: string;
  description: string | null;
  status: string;
}

export interface PriorOutreachMessageSummary {
  sequenceNumber: number;
  messageType: OutreachMessageType;
  status: string;
  preview: string;
}

export interface GroundedGenerationContext {
  brand: GroundedBrandContext;
  influencer: GroundedInfluencerContext;
  campaign: GroundedCampaignContext | null;
  outreachRecordId: string;
  outreachStatus: string;
  priorMessages: PriorOutreachMessageSummary[];
  messageType: OutreachMessageType;
  tone: AiMessageTone;
  additionalFocus?: string | null;
  customMessage?: string | null;
}

export interface BuiltAiPrompt {
  promptVersion: string;
  systemPrompt: string;
  userPrompt: string;
  promptInputsSnapshot: Record<string, unknown>;
}

const MAX_ADDITIONAL_FOCUS_LENGTH = 500;
const MAX_CUSTOM_MESSAGE_LENGTH = 2000;
const MAX_GENERATED_MESSAGE_LENGTH = 4000;

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const FORMATTED_PHONE_PATTERN =
  /(?:\+\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3,4}[\s.-]\d{4}\b|\+\d{1,3}[\s.-]?\d{6,14}\b|\b\d{10,13}\b/g;
const API_KEY_PATTERN =
  /\b(?:sk-[A-Za-z0-9_-]{12,}|gsk_[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{12,})\b/g;

/**
 * Redacts email addresses, phone numbers, and credential-like tokens before any
 * text is sent to external AI providers (including Google Gemini free tier).
 */
export function redactSensitivePii(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  return trimmed
    .replace(EMAIL_PATTERN, "[redacted-email]")
    .replace(API_KEY_PATTERN, "[redacted-credential]")
    .replace(FORMATTED_PHONE_PATTERN, "[redacted-phone]");
}

export function isValidAiTone(value: unknown): value is AiMessageTone {
  return (
    value === "friendly" ||
    value === "professional" ||
    value === "premium"
  );
}

export function sanitizeAdditionalFocus(
  raw: string | null | undefined
): { ok: true; data: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, data: null };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, data: null };
  }
  if (trimmed.length > MAX_ADDITIONAL_FOCUS_LENGTH) {
    return {
      ok: false,
      error: `Additional focus note must be ${MAX_ADDITIONAL_FOCUS_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, data: redactSensitivePii(trimmed) };
}

/**
 * Validates and redacts an optional ready-made custom Instagram DM supplied by
 * the user as a starting template or reference for AI-generated drafts.
 */
export function sanitizeCustomMessage(
  raw: string | null | undefined
): { ok: true; data: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, data: null };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, data: null };
  }
  if (trimmed.length > MAX_CUSTOM_MESSAGE_LENGTH) {
    return {
      ok: false,
      error: `Custom reference message must be ${MAX_CUSTOM_MESSAGE_LENGTH.toLocaleString("en-US")} characters or fewer.`,
    };
  }
  return { ok: true, data: redactSensitivePii(trimmed) };
}

function formatMetricLine(label: string, value: number | null, suffix = ""): string {
  if (value === null || value === undefined) {
    return `- ${label}: Not recorded (do not mention or estimate)`;
  }
  return `- ${label}: ${value.toLocaleString("en-US")}${suffix}`;
}

/**
 * Constructs a privacy-minimized, strictly grounded system + user prompt and
 * clean JSONB provenance snapshot using ONLY non-sensitive verified brand and
 * public creator profile fields. Never transmits emails, phone numbers, internal
 * evaluation notes, private general notes, or credentials.
 */
export function buildGroundedPrompts(
  ctx: GroundedGenerationContext
): BuiltAiPrompt {
  const toneSpec =
    AI_TONE_OPTIONS.find((t) => t.id === ctx.tone) ?? AI_TONE_OPTIONS[0];

  const safeVoice = redactSensitivePii(ctx.brand.voiceGuidelines);
  const safeTerms = redactSensitivePii(ctx.brand.collaborationTerms);
  const safeCampaignDesc = redactSensitivePii(ctx.campaign?.description);
  const safeFocus = redactSensitivePii(ctx.additionalFocus);
  const safeCustomMessage = redactSensitivePii(ctx.customMessage);

  const systemPrompt = [
    "You are an expert influencer partnerships copywriter crafting concise, authentic Instagram Direct Messages (DMs).",
    "",
    "STRICT GROUNDING & ANTI-HALLUCINATION RULES:",
    "1. Use ONLY the verified non-sensitive facts provided in the Verified Context below.",
    "2. NEVER invent or assume recent Reels/posts watched, audience demographics, creator achievements, sales figures, product efficacy claims, previous collaborations, or personal details not present in the context.",
    "3. If creator metrics, niche, location, collaboration terms, or campaign details say 'Not recorded' or 'None provided', omit them completely rather than guessing.",
    "4. Keep the Instagram DM concise (typically 70–140 words), natural, warm, and non-spammy. Avoid generic mass-outreach cliches (like 'We love your vibe!' or 'Amazing content!').",
    "5. Never make unsupported compensation, gifting, or product guarantees beyond what is written in Collaboration Terms or Additional Focus.",
    "6. Output MUST be valid JSON with exact keys: message (string), relevance_angle (string), facts_used (string[]), cautions (string[]).",
  ].join("\n");

  const brandLines = [
    `BRAND CONTEXT (Active Brand Workspace ONLY):`,
    `- Brand Name: ${ctx.brand.name}`,
    `- Industry / Category: ${ctx.brand.industry || "Not recorded"}`,
    `- Website: ${ctx.brand.websiteUrl || "Not recorded"}`,
    `- Brand Voice & Communication Guidelines: ${
      safeVoice || "Not specified — default to clear, respectful brand tone"
    }`,
    `- Collaboration Terms & Product Context: ${
      safeTerms || "Not specified — invite conversation without quoting unapproved compensation"
    }`,
  ];

  // Minimal non-sensitive creator context only (no emails, phones, private notes, or internal scores)
  const influencerLines = [
    `CREATOR CONTEXT (Minimal Public Profile Facts):`,
    `- Name: ${ctx.influencer.name}`,
    `- Instagram Handle: ${ctx.influencer.handle} (@${ctx.influencer.normalizedHandle})`,
    `- Niche: ${ctx.influencer.niche || "Not recorded"}`,
    `- Location: ${ctx.influencer.location || "Not recorded"}`,
    formatMetricLine("Follower Count", ctx.influencer.followerCount),
    formatMetricLine("Average Likes", ctx.influencer.avgLikes),
    formatMetricLine("Average Comments", ctx.influencer.avgComments),
    formatMetricLine("Engagement Rate", ctx.influencer.engagementRate, "%"),
  ];

  const campaignLines = ctx.campaign
    ? [
        `OPTIONAL CAMPAIGN CONTEXT:`,
        `- Campaign Name: ${ctx.campaign.name}`,
        `- Status: ${ctx.campaign.status}`,
        `- Description: ${safeCampaignDesc || "None provided"}`,
      ]
    : [`OPTIONAL CAMPAIGN CONTEXT: None attached (standalone brand outreach).`];

  const historyLines =
    ctx.messageType === "follow_up" && ctx.priorMessages.length > 0
      ? [
          `PRIOR OUTREACH ATTEMPTS FOR THIS BRAND-CREATOR PAIR:`,
          ...ctx.priorMessages.map(
            (m) =>
              `- Attempt #${m.sequenceNumber} (${m.messageType}, ${m.status}): ${
                redactSensitivePii(m.preview) ?? ""
              }`
          ),
        ]
      : [];

  const customReferenceLines = safeCustomMessage
    ? [
        `USER-SUPPLIED CUSTOM REFERENCE MESSAGE:`,
        `Use the ready-made Instagram message below as your creative starting point and structural/style reference. Adapt and tailor it for ${ctx.influencer.name} and ${ctx.brand.name} in the requested tone while strictly honoring all factual grounding rules (do NOT copy unverified claims):`,
        `"""`,
        safeCustomMessage,
        `"""`,
      ]
    : [];

  const taskLines = [
    `GENERATION PARAMETERS:`,
    `- Message Type: ${
      ctx.messageType === "initial_outreach"
        ? "Initial Instagram DM Outreach (first touch)"
        : "Follow-up Instagram DM (polite, non-pushy nudge building on prior outreach)"
    }`,
    `- Desired Tone: ${toneSpec.label} (${toneSpec.description})`,
    `- Current Outreach Pipeline Status: ${ctx.outreachStatus}`,
    safeFocus
      ? `- Admin Optional Angle / Focus: ${safeFocus}`
      : `- Admin Optional Angle / Focus: None`,
    ...(customReferenceLines.length > 0 ? ["", ...customReferenceLines] : []),
    "",
    `Return ONLY raw JSON (no markdown commentary outside JSON):`,
    `{`,
    `  "message": "<personalized Instagram DM ready for human review>",`,
    `  "relevance_angle": "<1 concise sentence explaining why the creator fits ${ctx.brand.name} using verified facts>",`,
    `  "facts_used": ["<list each verified fact referenced>"],`,
    `  "cautions": ["<note any missing context or items for human reviewer to double-check>"]`,
    `}`,
  ];

  const userPrompt = [
    ...brandLines,
    "",
    ...influencerLines,
    "",
    ...campaignLines,
    ...(historyLines.length > 0 ? ["", ...historyLines] : []),
    "",
    ...taskLines,
  ].join("\n");

  const promptInputsSnapshot: Record<string, unknown> = {
    prompt_version: AI_PROMPT_VERSION,
    message_type: ctx.messageType,
    tone: ctx.tone,
    additional_focus: safeFocus,
    has_custom_message: Boolean(safeCustomMessage),
    custom_message_preview: safeCustomMessage ? safeCustomMessage.slice(0, 240) : null,
    outreach_record_id: ctx.outreachRecordId,
    outreach_status: ctx.outreachStatus,
    privacy_minimized: true,
    brand: {
      id: ctx.brand.id,
      name: ctx.brand.name,
      slug: ctx.brand.slug,
      industry: ctx.brand.industry,
      has_voice_guidelines: Boolean(safeVoice),
      has_collaboration_terms: Boolean(safeTerms),
    },
    influencer: {
      id: ctx.influencer.id,
      name: ctx.influencer.name,
      normalized_handle: ctx.influencer.normalizedHandle,
      niche: ctx.influencer.niche,
      location: ctx.influencer.location,
      follower_count: ctx.influencer.followerCount,
      avg_likes: ctx.influencer.avgLikes,
      avg_comments: ctx.influencer.avgComments,
      engagement_rate: ctx.influencer.engagementRate,
    },
    campaign: ctx.campaign
      ? { id: ctx.campaign.id, name: ctx.campaign.name, status: ctx.campaign.status }
      : null,
    prior_message_count: ctx.priorMessages.length,
  };

  return {
    promptVersion: AI_PROMPT_VERSION,
    systemPrompt,
    userPrompt,
    promptInputsSnapshot,
  };
}

function extractJsonCandidate(rawText: string): string {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fencedMatch && fencedMatch[1]) {
    return fencedMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function toCleanStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 12);
}

/**
 * Parses and validates the JSON payload returned by an AI provider into a strict
 * structured generation object. Never accepts empty or malformed responses.
 */
export function parseStructuredGenerationOutput(
  rawText: string,
  meta: { tone: AiMessageTone; messageType: OutreachMessageType }
):
  | { ok: true; data: AiStructuredGenerationOutput }
  | { ok: false; error: string } {
  if (typeof rawText !== "string" || !rawText.trim()) {
    return {
      ok: false,
      error: "AI provider returned an empty response.",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonCandidate(rawText));
  } catch {
    return {
      ok: false,
      error:
        "AI provider returned an invalid structured response (malformed JSON).",
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      ok: false,
      error: "AI provider response was not a JSON object.",
    };
  }

  const record = parsed as Record<string, unknown>;
  const rawMessage = record.message;
  if (typeof rawMessage !== "string" || !rawMessage.trim()) {
    return {
      ok: false,
      error:
        "AI provider response did not contain a valid non-empty 'message' field.",
    };
  }

  const cleanMessage = rawMessage.trim();
  if (cleanMessage.length > MAX_GENERATED_MESSAGE_LENGTH) {
    return {
      ok: false,
      error: `Generated message exceeds the ${MAX_GENERATED_MESSAGE_LENGTH}-character limit.`,
    };
  }

  const relevanceAngle =
    typeof record.relevance_angle === "string" && record.relevance_angle.trim()
      ? record.relevance_angle.trim()
      : "Personalized using verified brand and creator profile facts.";

  return {
    ok: true,
    data: {
      message: cleanMessage,
      relevanceAngle,
      factsUsed: toCleanStringArray(record.facts_used),
      cautions: toCleanStringArray(record.cautions),
      tone: meta.tone,
      messageType: meta.messageType,
    },
  };
}
