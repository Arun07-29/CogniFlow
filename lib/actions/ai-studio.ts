"use server";

import { revalidatePath } from "next/cache";
import { verifyAdminSession } from "@/lib/auth";
import {
  buildGroundedPrompts,
  isValidAiTone,
  parseStructuredGenerationOutput,
  sanitizeAdditionalFocus,
  sanitizeCustomMessage,
} from "@/lib/ai/prompt-builder";
import {
  AiProviderError,
  generateWithPriorityRouting,
  isAiProviderSelection,
  resolveSupportedModel,
} from "@/lib/ai/providers";
import { sanitizeDatabaseError } from "@/lib/db-errors";
import { isValidUuid } from "@/lib/influencer-validation";
import { isOutreachMessageType } from "@/lib/outreach-validation";
import { createClient } from "@/lib/supabase/server";
import type {
  AiGenerationHistoryRecord,
  AiMessageTone,
  AiProviderSelection,
  AiStructuredGenerationOutput,
  BrandInfluencerStatus,
  CampaignStatus,
  CanonicalOutreachStatus,
  MessageState,
  OutreachMessageRecord,
  OutreachMessageType,
} from "@/types";

export interface GenerateAiOutreachInput {
  brandId: string;
  influencerId: string;
  campaignId?: string | null;
  messageType: OutreachMessageType;
  tone: AiMessageTone;
  provider?: AiProviderSelection;
  model?: string | null;
  additionalFocus?: string | null;
  customMessage?: string | null;
}

export interface GenerateAiOutreachResult {
  success: boolean;
  generation?: AiGenerationHistoryRecord;
  error?: string;
}

interface BrandRow {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  website_url: string | null;
  voice_guidelines: string | null;
  collaboration_terms: string | null;
}

interface InfluencerRow {
  id: string;
  name: string;
  handle: string;
  normalized_handle: string;
  niche: string | null;
  location: string | null;
  follower_count: number | string | null;
  avg_likes: number | string | null;
  avg_comments: number | string | null;
  engagement_rate: number | string | null;
}

interface RelRow {
  id: string;
  status: BrandInfluencerStatus;
}

interface OutreachRow {
  id: string;
  status: CanonicalOutreachStatus;
}

interface CampaignRow {
  id: string;
  brand_id: string;
  name: string;
  description: string | null;
  status: CampaignStatus;
}

interface PriorMessageRow {
  sequence_number: number;
  message_type: OutreachMessageType;
  status: MessageState;
  body: string;
  sent_copy: string | null;
}

interface InsertedGenerationRow {
  id: string;
  organization_id: string;
  brand_id: string;
  influencer_id: string;
  outreach_record_id: string;
  provider: string;
  model: string;
  prompt_version: string;
  raw_output: string;
  structured_output: AiStructuredGenerationOutput | null;
  generated_by: string | null;
  created_at: string;
}

function toNullableNumber(value: number | string | null): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Generates a personalized Instagram outreach message on the server using verified,
 * privacy-minimized Supabase records. Uses Google Gemini (primary) with automatic
 * fallback to Groq, persists exactly ONE provenance row into public.ai_generations
 * under the actual provider/model used, and never approves or sends messages automatically.
 */
export async function generateAiOutreachAction(
  input: GenerateAiOutreachInput
): Promise<GenerateAiOutreachResult> {
  const session = await verifyAdminSession();
  if (
    !session.isAuthenticated ||
    !session.isAdmin ||
    !session.organizationId ||
    !session.user?.id
  ) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  if (!isValidUuid(input.brandId) || !isValidUuid(input.influencerId)) {
    return {
      success: false,
      error: "Select a valid brand workspace and influencer.",
    };
  }

  const rawCampaignId = input.campaignId?.trim() || null;
  if (rawCampaignId && !isValidUuid(rawCampaignId)) {
    return { success: false, error: "Invalid optional campaign identifier." };
  }

  if (!isOutreachMessageType(input.messageType)) {
    return {
      success: false,
      error: "Message type must be initial_outreach or follow_up.",
    };
  }

  if (!isValidAiTone(input.tone)) {
    return {
      success: false,
      error: "Invalid tone selected.",
    };
  }

  const providerSelection: AiProviderSelection = input.provider ?? "auto";
  if (!isAiProviderSelection(providerSelection)) {
    return {
      success: false,
      error: "Unsupported AI provider selection.",
    };
  }

  if (providerSelection !== "auto") {
    const modelCheck = resolveSupportedModel(providerSelection, input.model);
    if (!modelCheck.ok) {
      return { success: false, error: modelCheck.error };
    }
  } else if (input.model?.trim()) {
    const geminiModelCheck = resolveSupportedModel("gemini", input.model);
    if (!geminiModelCheck.ok) {
      return { success: false, error: geminiModelCheck.error };
    }
  }

  const focusCheck = sanitizeAdditionalFocus(input.additionalFocus);
  if (!focusCheck.ok) {
    return { success: false, error: focusCheck.error };
  }

  const customMessageCheck = sanitizeCustomMessage(input.customMessage);
  if (!customMessageCheck.ok) {
    return { success: false, error: customMessageCheck.error };
  }

  try {
    const supabase = await createClient();

    // 1. Validate brand, influencer (minimal public fields only), and relationship ownership
    const [brandRes, influencerRes, relRes] = await Promise.all([
      supabase
        .from("brands")
        .select(
          "id, name, slug, industry, website_url, voice_guidelines, collaboration_terms"
        )
        .eq("id", input.brandId)
        .eq("organization_id", session.organizationId)
        .maybeSingle<BrandRow>(),
      supabase
        .from("influencers")
        .select(
          "id, name, handle, normalized_handle, niche, location, follower_count, avg_likes, avg_comments, engagement_rate"
        )
        .eq("id", input.influencerId)
        .eq("organization_id", session.organizationId)
        .maybeSingle<InfluencerRow>(),
      supabase
        .from("brand_influencers")
        .select("id, status")
        .eq("organization_id", session.organizationId)
        .eq("brand_id", input.brandId)
        .eq("influencer_id", input.influencerId)
        .maybeSingle<RelRow>(),
    ]);

    if (brandRes.error) {
      return {
        success: false,
        error: sanitizeDatabaseError(
          brandRes.error,
          "Unable to load brand workspace."
        ),
      };
    }
    if (!brandRes.data) {
      return {
        success: false,
        error: "Brand workspace not found in your organization.",
      };
    }

    if (influencerRes.error) {
      return {
        success: false,
        error: sanitizeDatabaseError(
          influencerRes.error,
          "Unable to load influencer profile."
        ),
      };
    }
    if (!influencerRes.data) {
      return {
        success: false,
        error: "Influencer not found in your organization.",
      };
    }

    if (relRes.error) {
      return {
        success: false,
        error: sanitizeDatabaseError(
          relRes.error,
          "Unable to verify brand-influencer association."
        ),
      };
    }
    if (!relRes.data || relRes.data.status === "archived") {
      return {
        success: false,
        error:
          "Influencer is not actively associated with the selected brand workspace.",
      };
    }

    const { data: outreachRow, error: outreachError } = await supabase
      .from("outreach_records")
      .select("id, status")
      .eq("organization_id", session.organizationId)
      .eq("brand_influencer_id", relRes.data.id)
      .eq("brand_id", brandRes.data.id)
      .eq("influencer_id", influencerRes.data.id)
      .maybeSingle<OutreachRow>();

    if (outreachError) {
      return {
        success: false,
        error: sanitizeDatabaseError(
          outreachError,
          "Unable to load baseline outreach record."
        ),
      };
    }
    if (!outreachRow) {
      return {
        success: false,
        error:
          "No baseline outreach record exists for this brand-influencer pair.",
      };
    }

    let campaignContext: {
      id: string;
      name: string;
      description: string | null;
      status: string;
    } | null = null;

    if (rawCampaignId) {
      const { data: campRow, error: campError } = await supabase
        .from("campaigns")
        .select("id, brand_id, name, description, status")
        .eq("id", rawCampaignId)
        .eq("organization_id", session.organizationId)
        .maybeSingle<CampaignRow>();

      if (campError) {
        return {
          success: false,
          error: sanitizeDatabaseError(campError, "Unable to load campaign context."),
        };
      }
      if (!campRow || campRow.brand_id !== brandRes.data.id) {
        return {
          success: false,
          error:
            "Optional campaign must belong to the same brand workspace.",
        };
      }
      campaignContext = {
        id: campRow.id,
        name: campRow.name,
        description: campRow.description,
        status: campRow.status,
      };
    }

    const { data: priorRows, error: priorError } = await supabase
      .from("outreach_messages")
      .select("sequence_number, message_type, status, body, sent_copy")
      .eq("organization_id", session.organizationId)
      .eq("outreach_record_id", outreachRow.id)
      .order("sequence_number", { ascending: true })
      .limit(5)
      .returns<PriorMessageRow[]>();

    if (priorError) {
      return {
        success: false,
        error: sanitizeDatabaseError(
          priorError,
          "Unable to load prior outreach messages."
        ),
      };
    }

    // 2. Construct privacy-minimized prompt (no email, phone, private notes, or credentials)
    const built = buildGroundedPrompts({
      brand: {
        id: brandRes.data.id,
        name: brandRes.data.name,
        slug: brandRes.data.slug,
        industry: brandRes.data.industry,
        websiteUrl: brandRes.data.website_url,
        voiceGuidelines: brandRes.data.voice_guidelines,
        collaborationTerms: brandRes.data.collaboration_terms,
      },
      influencer: {
        id: influencerRes.data.id,
        name: influencerRes.data.name,
        handle: influencerRes.data.handle,
        normalizedHandle: influencerRes.data.normalized_handle,
        niche: influencerRes.data.niche,
        location: influencerRes.data.location,
        followerCount: toNullableNumber(influencerRes.data.follower_count),
        avgLikes: toNullableNumber(influencerRes.data.avg_likes),
        avgComments: toNullableNumber(influencerRes.data.avg_comments),
        engagementRate: toNullableNumber(influencerRes.data.engagement_rate),
      },
      campaign: campaignContext,
      outreachRecordId: outreachRow.id,
      outreachStatus: outreachRow.status,
      priorMessages: (priorRows ?? []).map((row) => ({
        sequenceNumber: row.sequence_number,
        messageType: row.message_type,
        status: row.status,
        preview: (row.sent_copy ?? row.body).slice(0, 240),
      })),
      messageType: input.messageType,
      tone: input.tone,
      additionalFocus: focusCheck.data,
      customMessage: customMessageCheck.data,
    });

    // 3. Call server-side provider routing (Gemini primary -> Groq fallback)
    const routingOutcome = await generateWithPriorityRouting({
      requestedSelection: providerSelection,
      requestedModel: input.model,
      systemPrompt: built.systemPrompt,
      userPrompt: built.userPrompt,
    });

    const completion = routingOutcome.completion;

    // 4. Validate structured output strictly before saving provenance
    const parsedOutput = parseStructuredGenerationOutput(completion.rawText, {
      tone: input.tone,
      messageType: input.messageType,
    });

    if (!parsedOutput.ok) {
      return { success: false, error: parsedOutput.error };
    }

    const provenanceInputs: Record<string, unknown> = {
      ...built.promptInputsSnapshot,
      routing_mode: providerSelection,
      fallback_used: routingOutcome.fallbackUsed,
      fallback_from_provider: routingOutcome.fallbackFromProvider,
      fallback_reason: routingOutcome.fallbackReason,
    };

    // 5. Persist exactly ONE immutable provenance row identifying the actual provider/model used
    const { data: savedGen, error: insertError } = await supabase
      .from("ai_generations")
      .insert({
        organization_id: session.organizationId,
        brand_id: brandRes.data.id,
        influencer_id: influencerRes.data.id,
        outreach_record_id: outreachRow.id,
        provider: completion.provider,
        model: completion.model,
        prompt_version: built.promptVersion,
        prompt_inputs: provenanceInputs,
        raw_output: completion.rawText,
        structured_output: parsedOutput.data,
        generated_by: session.user.id,
      })
      .select(
        "id, organization_id, brand_id, influencer_id, outreach_record_id, provider, model, prompt_version, raw_output, structured_output, generated_by, created_at"
      )
      .single<InsertedGenerationRow>();

    if (insertError || !savedGen) {
      return {
        success: false,
        error: sanitizeDatabaseError(
          insertError,
          "Generated pitch could not be saved."
        ),
      };
    }

    revalidatePath("/ai-studio");

    return {
      success: true,
      generation: {
        id: savedGen.id,
        organizationId: savedGen.organization_id,
        brandId: savedGen.brand_id,
        influencerId: savedGen.influencer_id,
        outreachRecordId: savedGen.outreach_record_id,
        provider: savedGen.provider,
        model: savedGen.model,
        promptVersion: savedGen.prompt_version,
        rawOutput: savedGen.raw_output,
        structuredOutput: savedGen.structured_output,
        generatedBy: savedGen.generated_by,
        createdAt: savedGen.created_at,
        fallbackUsed: routingOutcome.fallbackUsed,
        fallbackFromProvider: routingOutcome.fallbackFromProvider,
        fallbackReason: routingOutcome.fallbackReason,
      },
    };
  } catch (err) {
    if (err instanceof AiProviderError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to generate outreach message.",
    };
  }
}

export interface FetchAiCreatorMessagesResult {
  success: boolean;
  messages: OutreachMessageRecord[];
  error?: string;
}

/**
 * Loads existing outreach_messages for a selected outreach_record_id so the admin
 * can review saved drafts, approve, copy, or confirm manual sending right from AI Studio.
 */
export async function fetchAiCreatorMessagesAction(
  outreachRecordId: string
): Promise<FetchAiCreatorMessagesResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      messages: [],
      error: session.error || "Administrator authentication required.",
    };
  }

  if (!isValidUuid(outreachRecordId)) {
    return {
      success: false,
      messages: [],
      error: "Invalid outreach record identifier.",
    };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("outreach_messages")
      .select(
        "id, organization_id, outreach_record_id, ai_generation_id, message_type, sequence_number, body, status, approved_at, approved_by, sent_at, sent_by, sent_copy, created_at, updated_at"
      )
      .eq("organization_id", session.organizationId)
      .eq("outreach_record_id", outreachRecordId)
      .order("sequence_number", { ascending: true })
      .returns<
        Array<{
          id: string;
          organization_id: string;
          outreach_record_id: string;
          ai_generation_id: string | null;
          message_type: OutreachMessageType;
          sequence_number: number;
          body: string;
          status: MessageState;
          approved_at: string | null;
          approved_by: string | null;
          sent_at: string | null;
          sent_by: string | null;
          sent_copy: string | null;
          created_at: string;
          updated_at: string;
        }>
      >();

    if (error) {
      return {
        success: false,
        messages: [],
        error: sanitizeDatabaseError(error, "Failed to load outreach drafts."),
      };
    }

    return {
      success: true,
      messages: (data ?? []).map((row) => ({
        id: row.id,
        organizationId: row.organization_id,
        outreachRecordId: row.outreach_record_id,
        aiGenerationId: row.ai_generation_id,
        messageType: row.message_type,
        sequenceNumber: row.sequence_number,
        body: row.body,
        status: row.status,
        approvedAt: row.approved_at,
        approvedBy: row.approved_by,
        sentAt: row.sent_at,
        sentBy: row.sent_by,
        sentCopy: row.sent_copy,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
    };
  } catch (err) {
    return {
      success: false,
      messages: [],
      error:
        err instanceof Error
          ? err.message
          : "Failed to load outreach drafts.",
    };
  }
}
