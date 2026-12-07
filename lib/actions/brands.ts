"use server";

import { revalidatePath } from "next/cache";
import { verifyAdminSession } from "@/lib/auth";
import {
  validateBrandProfilePayload,
  type BrandProfileInputPayload,
} from "@/lib/campaign-validation";
import { isValidUuid } from "@/lib/influencer-validation";
import { createClient } from "@/lib/supabase/server";

export interface BrandActionResult {
  success: boolean;
  error?: string;
}

/**
 * Updates editable brand workspace metadata (industry, website, voice guidelines,
 * collaboration terms) scoped strictly to the authenticated admin's organization.
 */
export async function updateBrandProfileAction(
  brandId: string,
  input: BrandProfileInputPayload
): Promise<BrandActionResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  if (!isValidUuid(brandId)) {
    return { success: false, error: "Invalid brand identifier." };
  }

  const validation = validateBrandProfilePayload(input);
  if (!validation.ok) {
    return { success: false, error: validation.error };
  }

  try {
    const supabase = await createClient();
    const { error: updateError } = await supabase
      .from("brands")
      .update({
        industry: validation.data.industry,
        website_url: validation.data.websiteUrl,
        voice_guidelines: validation.data.voiceGuidelines,
        collaboration_terms: validation.data.collaborationTerms,
      })
      .eq("id", brandId)
      .eq("organization_id", session.organizationId);

    if (updateError) {
      return { success: false, error: updateError.message };
    }

    revalidatePath("/brands");
    revalidatePath("/ai-studio");
    revalidatePath("/dashboard");
    revalidatePath("/", "layout");

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update brand profile settings.",
    };
  }
}
