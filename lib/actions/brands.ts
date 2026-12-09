"use server";

import { revalidatePath } from "next/cache";
import { verifyAdminSession } from "@/lib/auth";
import {
  validateBrandProfilePayload,
  validateCreateBrandPayload,
  type BrandProfileInputPayload,
  type CreateBrandInputPayload,
} from "@/lib/campaign-validation";
import type { Brand } from "@/types";
import { sanitizeDatabaseError } from "@/lib/db-errors";
import { isValidUuid } from "@/lib/influencer-validation";
import { createClient } from "@/lib/supabase/server";

export interface BrandActionResult {
  success: boolean;
  error?: string;
  brand?: Brand;
}

/**
 * Creates a new client brand workspace scoped strictly to the authenticated
 * administrator's organization, generating a unique internal slug automatically.
 */
export async function createBrandWorkspaceAction(
  input: CreateBrandInputPayload
): Promise<BrandActionResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  const validation = validateCreateBrandPayload(input);
  if (!validation.ok) {
    return { success: false, error: validation.error };
  }

  try {
    const supabase = await createClient();

    // Check existing brands in org to prevent duplicate brand names and ensure slug uniqueness
    const { data: existingBrands, error: fetchError } = await supabase
      .from("brands")
      .select("id, name, slug")
      .eq("organization_id", session.organizationId);

    if (fetchError) {
      return {
        success: false,
        error: sanitizeDatabaseError(fetchError, "Failed to verify existing brands."),
      };
    }

    const nameLower = validation.data.name.toLowerCase();
    const existingList = existingBrands || [];
    if (existingList.some((b) => b.name.trim().toLowerCase() === nameLower)) {
      return {
        success: false,
        error: `A brand workspace named "${validation.data.name}" already exists.`,
      };
    }

    const usedSlugs = new Set(existingList.map((b) => b.slug));
    let uniqueSlug = validation.data.slug;
    let suffix = 2;
    while (usedSlugs.has(uniqueSlug)) {
      uniqueSlug = `${validation.data.slug}-${suffix}`;
      suffix += 1;
    }

    const { data: inserted, error: insertError } = await supabase
      .from("brands")
      .insert({
        organization_id: session.organizationId,
        name: validation.data.name,
        slug: uniqueSlug,
        industry: validation.data.industry,
        website_url: validation.data.websiteUrl,
      })
      .select("*")
      .single();

    if (insertError || !inserted) {
      return {
        success: false,
        error: sanitizeDatabaseError(
          insertError,
          "Failed to create brand workspace."
        ),
      };
    }

    revalidatePath("/brands");
    revalidatePath("/influencers");
    revalidatePath("/outreach");
    revalidatePath("/campaigns");
    revalidatePath("/ai-studio");
    revalidatePath("/dashboard");
    revalidatePath("/showcase");
    revalidatePath("/", "layout");

    return {
      success: true,
      brand: inserted as Brand,
    };
  } catch (err) {
    return {
      success: false,
      error: sanitizeDatabaseError(err, "Failed to create brand workspace."),
    };
  }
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
      return {
        success: false,
        error: sanitizeDatabaseError(
          updateError,
          "Failed to update brand profile settings."
        ),
      };
    }

    revalidatePath("/brands");
    revalidatePath("/ai-studio");
    revalidatePath("/dashboard");
    revalidatePath("/", "layout");

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: sanitizeDatabaseError(
        err,
        "Failed to update brand profile settings."
      ),
    };
  }
}
