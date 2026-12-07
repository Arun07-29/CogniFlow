"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { verifyAdminSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_BRAND_COOKIE } from "@/lib/workspace";

export interface SetActiveBrandResult {
  success: boolean;
  brandId?: string;
  error?: string;
}

/**
 * Persists the administrator's selected brand workspace in an HTTP cookie
 * after verifying the brand belongs to the authenticated admin's organization.
 */
export async function setActiveBrandAction(
  brandId: string
): Promise<SetActiveBrandResult> {
  const session = await verifyAdminSession();

  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  const trimmedBrandId = brandId?.trim();
  if (!trimmedBrandId) {
    return { success: false, error: "Invalid brand identifier." };
  }

  try {
    const supabase = await createClient();
    const { data: brand, error } = await supabase
      .from("brands")
      .select("id")
      .eq("id", trimmedBrandId)
      .eq("organization_id", session.organizationId)
      .maybeSingle();

    if (error || !brand) {
      return {
        success: false,
        error: error?.message || "Brand workspace not found.",
      };
    }

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_BRAND_COOKIE, brand.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
    });

    revalidatePath("/", "layout");

    return { success: true, brandId: brand.id };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update active brand workspace.",
    };
  }
}
