"use server";

import { revalidatePath } from "next/cache";
import { verifyAdminSession } from "@/lib/auth";
import {
  validateCampaignPayload,
  type CampaignInputPayload,
} from "@/lib/campaign-validation";
import { sanitizeDatabaseError } from "@/lib/db-errors";
import { isValidUuid } from "@/lib/influencer-validation";
import { createClient } from "@/lib/supabase/server";

export interface CampaignActionResult {
  success: boolean;
  campaignId?: string;
  error?: string;
}

function revalidateCampaignRoutes() {
  revalidatePath("/campaigns");
  revalidatePath("/dashboard");
  revalidatePath("/outreach");
  revalidatePath("/ai-studio");
  revalidatePath("/brands");
  revalidatePath("/showcase");
}

/**
 * Creates an optional campaign scoped strictly to a brand belonging to the
 * authenticated administrator's organization.
 */
export async function createCampaignAction(
  input: CampaignInputPayload
): Promise<CampaignActionResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  const validation = validateCampaignPayload(input);
  if (!validation.ok) {
    return { success: false, error: validation.error };
  }

  try {
    const supabase = await createClient();
    const { data: brand, error: brandError } = await supabase
      .from("brands")
      .select("id")
      .eq("id", validation.data.brandId)
      .eq("organization_id", session.organizationId)
      .maybeSingle<{ id: string }>();

    if (brandError || !brand) {
      return {
        success: false,
        error: brandError
          ? sanitizeDatabaseError(
              brandError,
              "Unable to verify selected brand workspace."
            )
          : "Selected brand workspace was not found.",
      };
    }

    const { data: created, error: insertError } = await supabase
      .from("campaigns")
      .insert({
        organization_id: session.organizationId,
        brand_id: validation.data.brandId,
        name: validation.data.name,
        description: validation.data.description,
        status: validation.data.status,
        budget: validation.data.budget,
        start_date: validation.data.startDate,
        end_date: validation.data.endDate,
      })
      .select("id")
      .single<{ id: string }>();

    if (insertError || !created) {
      return {
        success: false,
        error: sanitizeDatabaseError(insertError, "Failed to create campaign."),
      };
    }

    revalidateCampaignRoutes();
    return { success: true, campaignId: created.id };
  } catch (err) {
    return {
      success: false,
      error: sanitizeDatabaseError(err, "Failed to create campaign."),
    };
  }
}

/**
 * Updates an existing campaign owned by the authenticated administrator's
 * organization. Brand ownership is preserved once created so outreach links
 * stay aligned with composite foreign keys.
 */
export async function updateCampaignAction(
  campaignId: string,
  input: CampaignInputPayload
): Promise<CampaignActionResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  if (!isValidUuid(campaignId)) {
    return { success: false, error: "Invalid campaign identifier." };
  }

  const validation = validateCampaignPayload(input);
  if (!validation.ok) {
    return { success: false, error: validation.error };
  }

  try {
    const supabase = await createClient();
    const { data: existing, error: fetchError } = await supabase
      .from("campaigns")
      .select("id, brand_id")
      .eq("id", campaignId)
      .eq("organization_id", session.organizationId)
      .maybeSingle<{ id: string; brand_id: string }>();

    if (fetchError || !existing) {
      return {
        success: false,
        error: fetchError
          ? sanitizeDatabaseError(fetchError, "Unable to load campaign.")
          : "Campaign not found in your organization.",
      };
    }

    if (existing.brand_id !== validation.data.brandId) {
      return {
        success: false,
        error:
          "Campaign brand workspace cannot be changed after creation to preserve cross-brand outreach integrity.",
      };
    }

    const { error: updateError } = await supabase
      .from("campaigns")
      .update({
        name: validation.data.name,
        description: validation.data.description,
        status: validation.data.status,
        budget: validation.data.budget,
        start_date: validation.data.startDate,
        end_date: validation.data.endDate,
      })
      .eq("id", campaignId)
      .eq("organization_id", session.organizationId);

    if (updateError) {
      return {
        success: false,
        error: sanitizeDatabaseError(updateError, "Failed to update campaign."),
      };
    }

    revalidateCampaignRoutes();
    return { success: true, campaignId };
  } catch (err) {
    return {
      success: false,
      error: sanitizeDatabaseError(err, "Failed to update campaign."),
    };
  }
}

/**
 * Deletes an optional campaign. Database constraint ON DELETE SET NULL (campaign_id)
 * clears only campaign_id on linked outreach_records without deleting outreach history.
 */
export async function deleteCampaignAction(
  campaignId: string
): Promise<CampaignActionResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  if (!isValidUuid(campaignId)) {
    return { success: false, error: "Invalid campaign identifier." };
  }

  try {
    const supabase = await createClient();
    const { error: deleteError } = await supabase
      .from("campaigns")
      .delete()
      .eq("id", campaignId)
      .eq("organization_id", session.organizationId);

    if (deleteError) {
      return {
        success: false,
        error: sanitizeDatabaseError(deleteError, "Failed to delete campaign."),
      };
    }

    revalidateCampaignRoutes();
    return { success: true, campaignId };
  } catch (err) {
    return {
      success: false,
      error: sanitizeDatabaseError(err, "Failed to delete campaign."),
    };
  }
}
