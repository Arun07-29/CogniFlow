"use server";

import { revalidatePath } from "next/cache";
import { verifyAdminSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  isValidUuid,
  validateBrandAssignmentInput,
  validateInfluencerPayload,
  type BrandAssignmentInput,
  type InfluencerInputPayload,
  type ValidatedBrandAssignment,
} from "@/lib/influencer-validation";
import type { BrandInfluencerStatus } from "@/types";

export interface InfluencerActionResult {
  success: boolean;
  influencerId?: string;
  error?: string;
}

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

interface EnsureAssociationOutcome {
  ok: true;
  brandInfluencerId: string;
  createdAssociation: boolean;
  createdOutreach: boolean;
}

interface EnsureAssociationFailure {
  ok: false;
  error: string;
}

/**
 * Compensating cleanup helper for newly inserted brand_influencers rows.
 * Explicitly surfaces cleanup failures if rollback itself fails.
 */
async function cleanupBrandAssociations(
  supabase: SupabaseServerClient,
  organizationId: string,
  brandInfluencerIds: string[]
): Promise<string | null> {
  if (brandInfluencerIds.length === 0) return null;

  const { error: cleanupError } = await supabase
    .from("brand_influencers")
    .delete()
    .eq("organization_id", organizationId)
    .in("id", brandInfluencerIds);

  if (cleanupError) {
    return `Compensating cleanup of partial brand associations (${brandInfluencerIds.join(", ")}) failed: ${cleanupError.message}`;
  }
  return null;
}

/**
 * Compensating cleanup helper for a newly inserted influencer row.
 * Explicitly surfaces cleanup failures if rollback itself fails.
 */
async function cleanupCreatedInfluencer(
  supabase: SupabaseServerClient,
  organizationId: string,
  influencerId: string
): Promise<string | null> {
  const { error: cleanupError } = await supabase
    .from("influencers")
    .delete()
    .eq("organization_id", organizationId)
    .eq("id", influencerId);

  if (cleanupError) {
    return `Compensating cleanup of newly created influencer (${influencerId}) failed: ${cleanupError.message}`;
  }
  return null;
}

/**
 * Idempotently creates or updates a brand_influencers relationship and creates
 * a baseline outreach_records entry ('not_contacted') ONLY if one does not already exist.
 * Never overwrites or resets an existing outreach_records status.
 */
async function ensureBrandAssociationAndBaselineOutreach(
  supabase: SupabaseServerClient,
  organizationId: string,
  adminUserId: string,
  influencerId: string,
  assignment: ValidatedBrandAssignment
): Promise<EnsureAssociationOutcome | EnsureAssociationFailure> {
  // 1. Check whether brand_influencers already exists for (brand_id, influencer_id)
  const { data: existingRel, error: relLookupError } = await supabase
    .from("brand_influencers")
    .select("id, status")
    .eq("organization_id", organizationId)
    .eq("brand_id", assignment.brandId)
    .eq("influencer_id", influencerId)
    .maybeSingle<{ id: string; status: BrandInfluencerStatus }>();

  if (relLookupError) {
    return { ok: false, error: relLookupError.message };
  }

  let brandInfluencerId: string;
  let createdAssociation = false;

  if (existingRel) {
    // Update existing relationship metadata (reactivating if previously archived and caller didn't pass archived)
    const { error: updateRelError } = await supabase
      .from("brand_influencers")
      .update({
        fit_score: assignment.fitScore,
        fit_rationale: assignment.fitRationale,
        internal_notes: assignment.internalNotes,
        status: assignment.status,
      })
      .eq("id", existingRel.id)
      .eq("organization_id", organizationId);

    if (updateRelError) {
      return { ok: false, error: updateRelError.message };
    }

    brandInfluencerId = existingRel.id;
  } else {
    const { data: insertedRel, error: insertRelError } = await supabase
      .from("brand_influencers")
      .insert({
        organization_id: organizationId,
        brand_id: assignment.brandId,
        influencer_id: influencerId,
        fit_score: assignment.fitScore,
        fit_rationale: assignment.fitRationale,
        internal_notes: assignment.internalNotes,
        status: assignment.status,
      })
      .select("id")
      .single<{ id: string }>();

    if (insertRelError) {
      // Handle rare concurrent insert race idempotently
      if (insertRelError.code === "23505") {
        const { data: racedRel, error: racedLookupError } = await supabase
          .from("brand_influencers")
          .select("id")
          .eq("organization_id", organizationId)
          .eq("brand_id", assignment.brandId)
          .eq("influencer_id", influencerId)
          .maybeSingle<{ id: string }>();

        if (racedLookupError || !racedRel) {
          return {
            ok: false,
            error:
              racedLookupError?.message ||
              "Duplicate brand association conflict could not be resolved.",
          };
        }
        brandInfluencerId = racedRel.id;
      } else {
        return { ok: false, error: insertRelError.message };
      }
    } else {
      brandInfluencerId = insertedRel.id;
      createdAssociation = true;
    }
  }

  // 2. Check if outreach_records already exists — NEVER overwrite/reset existing status
  const { data: existingOutreach, error: outreachLookupError } = await supabase
    .from("outreach_records")
    .select("id, status")
    .eq("organization_id", organizationId)
    .eq("brand_id", assignment.brandId)
    .eq("influencer_id", influencerId)
    .maybeSingle<{ id: string; status: string }>();

  if (outreachLookupError) {
    if (createdAssociation) {
      const cleanupMsg = await cleanupBrandAssociations(
        supabase,
        organizationId,
        [brandInfluencerId]
      );
      if (cleanupMsg) {
        return {
          ok: false,
          error: `${outreachLookupError.message}. ${cleanupMsg}`,
        };
      }
    }
    return { ok: false, error: outreachLookupError.message };
  }

  if (existingOutreach) {
    return {
      ok: true,
      brandInfluencerId,
      createdAssociation,
      createdOutreach: false,
    };
  }

  // 3. Create baseline outreach_records row only when one does not already exist
  const { error: insertOutreachError } = await supabase
    .from("outreach_records")
    .insert({
      organization_id: organizationId,
      brand_id: assignment.brandId,
      influencer_id: influencerId,
      brand_influencer_id: brandInfluencerId,
      status: "not_contacted",
      status_updated_by: adminUserId,
    });

  if (insertOutreachError) {
    // Concurrent duplicate insert: leave existing record untouched
    if (insertOutreachError.code === "23505") {
      return {
        ok: true,
        brandInfluencerId,
        createdAssociation,
        createdOutreach: false,
      };
    }

    if (createdAssociation) {
      const cleanupMsg = await cleanupBrandAssociations(
        supabase,
        organizationId,
        [brandInfluencerId]
      );
      if (cleanupMsg) {
        return {
          ok: false,
          error: `Failed to initialize baseline outreach record (${insertOutreachError.message}). ${cleanupMsg}`,
        };
      }
    }

    return {
      ok: false,
      error: `Failed to initialize baseline outreach record: ${insertOutreachError.message}`,
    };
  }

  return {
    ok: true,
    brandInfluencerId,
    createdAssociation,
    createdOutreach: true,
  };
}

/**
 * Validates that all target brandIds exist and belong to the authenticated organization.
 */
async function verifyOrganizationBrands(
  supabase: SupabaseServerClient,
  organizationId: string,
  brandIds: string[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (brandIds.length === 0) return { ok: true };

  const uniqueBrandIds = Array.from(new Set(brandIds));
  const { data: validBrands, error } = await supabase
    .from("brands")
    .select("id")
    .eq("organization_id", organizationId)
    .in("id", uniqueBrandIds)
    .returns<Array<{ id: string }>>();

  if (error) {
    return { ok: false, error: error.message };
  }

  if ((validBrands ?? []).length !== uniqueBrandIds.length) {
    return {
      ok: false,
      error:
        "One or more selected brand workspaces do not belong to your organization.",
    };
  }

  return { ok: true };
}

/**
 * Creates a new influencer in public.influencers and optionally links one or
 * more brands (initializing baseline 'not_contacted' outreach_records).
 */
export async function createInfluencerAction(
  input: InfluencerInputPayload,
  brandAssignments: BrandAssignmentInput[] = []
): Promise<InfluencerActionResult> {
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

  const validatedInput = validateInfluencerPayload(input);
  if (!validatedInput.ok) {
    return { success: false, error: validatedInput.error };
  }

  const validatedAssignments: ValidatedBrandAssignment[] = [];
  const seenBrandIds = new Set<string>();
  for (const rawAssignment of brandAssignments) {
    const res = validateBrandAssignmentInput(rawAssignment);
    if (!res.ok) {
      return { success: false, error: res.error };
    }
    if (!seenBrandIds.has(res.data.brandId)) {
      seenBrandIds.add(res.data.brandId);
      validatedAssignments.push(res.data);
    }
  }

  try {
    const supabase = await createClient();

    // Validate brand ownership before creating any records
    const brandCheck = await verifyOrganizationBrands(
      supabase,
      session.organizationId,
      validatedAssignments.map((a) => a.brandId)
    );
    if (!brandCheck.ok) {
      return { success: false, error: brandCheck.error };
    }

    const payload = validatedInput.data;
    const { data: createdInfluencer, error: insertError } = await supabase
      .from("influencers")
      .insert({
        organization_id: session.organizationId,
        name: payload.name,
        handle: payload.handle,
        normalized_handle: payload.normalizedHandle,
        profile_url: payload.profileUrl,
        niche: payload.niche,
        location: payload.location,
        email: payload.email,
        follower_count: payload.followerCount,
        avg_likes: payload.avgLikes,
        avg_comments: payload.avgComments,
        engagement_rate: payload.engagementRate,
        metrics_source: payload.metricsSource,
        metrics_notes: payload.metricsNotes,
        general_notes: payload.generalNotes,
      })
      .select("id")
      .single<{ id: string }>();

    if (insertError) {
      if (insertError.code === "23505") {
        return {
          success: false,
          error: `An influencer with handle @${payload.normalizedHandle} already exists in your organization.`,
        };
      }
      return { success: false, error: insertError.message };
    }

    for (const assignment of validatedAssignments) {
      const linkResult = await ensureBrandAssociationAndBaselineOutreach(
        supabase,
        session.organizationId,
        session.user.id,
        createdInfluencer.id,
        assignment
      );

      if (!linkResult.ok) {
        const cleanupErrorMsg = await cleanupCreatedInfluencer(
          supabase,
          session.organizationId,
          createdInfluencer.id
        );
        if (cleanupErrorMsg) {
          return {
            success: false,
            error: `Influencer creation aborted (${linkResult.error}). ${cleanupErrorMsg}`,
          };
        }
        return {
          success: false,
          error: `Influencer creation aborted and rolled back: ${linkResult.error}`,
        };
      }
    }

    revalidatePath("/influencers");
    revalidatePath("/showcase");

    return { success: true, influencerId: createdInfluencer.id };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to create influencer.",
    };
  }
}

/**
 * Updates an existing influencer profile scoped strictly to the authenticated organization.
 */
export async function updateInfluencerAction(
  influencerId: string,
  input: InfluencerInputPayload
): Promise<InfluencerActionResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  if (!isValidUuid(influencerId)) {
    return { success: false, error: "Invalid influencer identifier." };
  }

  const validatedInput = validateInfluencerPayload(input);
  if (!validatedInput.ok) {
    return { success: false, error: validatedInput.error };
  }

  try {
    const supabase = await createClient();
    const payload = validatedInput.data;

    const { data: updated, error } = await supabase
      .from("influencers")
      .update({
        name: payload.name,
        handle: payload.handle,
        normalized_handle: payload.normalizedHandle,
        profile_url: payload.profileUrl,
        niche: payload.niche,
        location: payload.location,
        email: payload.email,
        follower_count: payload.followerCount,
        avg_likes: payload.avgLikes,
        avg_comments: payload.avgComments,
        engagement_rate: payload.engagementRate,
        metrics_source: payload.metricsSource,
        metrics_notes: payload.metricsNotes,
        general_notes: payload.generalNotes,
      })
      .eq("id", influencerId)
      .eq("organization_id", session.organizationId)
      .select("id")
      .maybeSingle<{ id: string }>();

    if (error) {
      if (error.code === "23505") {
        return {
          success: false,
          error: `Another influencer with handle @${payload.normalizedHandle} already exists in your organization.`,
        };
      }
      return { success: false, error: error.message };
    }

    if (!updated) {
      return {
        success: false,
        error: "Influencer not found in your organization.",
      };
    }

    revalidatePath("/influencers");
    revalidatePath("/showcase");

    return { success: true, influencerId: updated.id };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to update influencer.",
    };
  }
}

/**
 * Assigns an existing influencer to one or more brands (or updates fit score,
 * rationale, notes, and relationship status) and ensures baseline outreach_records exist.
 */
export async function assignInfluencerBrandsAction(
  influencerId: string,
  assignments: BrandAssignmentInput[]
): Promise<InfluencerActionResult> {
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

  if (!isValidUuid(influencerId)) {
    return { success: false, error: "Invalid influencer identifier." };
  }

  if (!assignments || assignments.length === 0) {
    return {
      success: false,
      error: "Select at least one brand workspace to assign.",
    };
  }

  const validatedAssignments: ValidatedBrandAssignment[] = [];
  const seenBrandIds = new Set<string>();
  for (const rawAssignment of assignments) {
    const res = validateBrandAssignmentInput(rawAssignment);
    if (!res.ok) {
      return { success: false, error: res.error };
    }
    if (!seenBrandIds.has(res.data.brandId)) {
      seenBrandIds.add(res.data.brandId);
      validatedAssignments.push(res.data);
    }
  }

  try {
    const supabase = await createClient();

    // Verify influencer ownership
    const { data: influencer, error: influencerError } = await supabase
      .from("influencers")
      .select("id")
      .eq("id", influencerId)
      .eq("organization_id", session.organizationId)
      .maybeSingle<{ id: string }>();

    if (influencerError) {
      return { success: false, error: influencerError.message };
    }
    if (!influencer) {
      return {
        success: false,
        error: "Influencer not found in your organization.",
      };
    }

    // Verify all target brands belong to the authenticated organization
    const brandCheck = await verifyOrganizationBrands(
      supabase,
      session.organizationId,
      validatedAssignments.map((a) => a.brandId)
    );
    if (!brandCheck.ok) {
      return { success: false, error: brandCheck.error };
    }

    const newlyCreatedAssociationIds: string[] = [];

    for (const assignment of validatedAssignments) {
      const outcome = await ensureBrandAssociationAndBaselineOutreach(
        supabase,
        session.organizationId,
        session.user.id,
        influencerId,
        assignment
      );

      if (!outcome.ok) {
        const cleanupErrorMsg = await cleanupBrandAssociations(
          supabase,
          session.organizationId,
          newlyCreatedAssociationIds
        );
        if (cleanupErrorMsg) {
          return {
            success: false,
            error: `Brand assignment failed (${outcome.error}). ${cleanupErrorMsg}`,
          };
        }
        return {
          success: false,
          error: `Brand assignment failed and new associations were rolled back: ${outcome.error}`,
        };
      }

      if (outcome.createdAssociation) {
        newlyCreatedAssociationIds.push(outcome.brandInfluencerId);
      }
    }

    revalidatePath("/influencers");
    revalidatePath("/showcase");

    return { success: true, influencerId };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to assign brand workspaces.",
    };
  }
}

/**
 * Safely archives a brand-influencer association (status = 'archived') instead
 * of hard-deleting it, preserving outreach_records, outreach_messages, and audit history.
 */
export async function archiveBrandAssociationAction(
  influencerId: string,
  brandId: string
): Promise<InfluencerActionResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  if (!isValidUuid(influencerId) || !isValidUuid(brandId)) {
    return {
      success: false,
      error: "Invalid influencer or brand identifier.",
    };
  }

  try {
    const supabase = await createClient();

    const { data: updated, error } = await supabase
      .from("brand_influencers")
      .update({ status: "archived" })
      .eq("organization_id", session.organizationId)
      .eq("influencer_id", influencerId)
      .eq("brand_id", brandId)
      .select("id")
      .maybeSingle<{ id: string }>();

    if (error) {
      return { success: false, error: error.message };
    }

    if (!updated) {
      return {
        success: false,
        error: "Brand association not found in your organization.",
      };
    }

    revalidatePath("/influencers");
    revalidatePath("/showcase");

    return { success: true, influencerId };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to archive brand association.",
    };
  }
}
