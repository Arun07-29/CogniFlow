import { cache } from "react";
import { cookies } from "next/headers";
import { verifyAdminSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Brand, BrandWorkspaceSummary, Organization } from "@/types";

export const ACTIVE_BRAND_COOKIE = "cogniflow_active_brand";

export interface WorkspaceContextResult {
  organization: Organization | null;
  brands: Brand[];
  activeBrandId: string | null;
  error?: string;
}

export interface BrandsWithStatsResult {
  brands: BrandWorkspaceSummary[];
  activeBrandId: string | null;
  error?: string;
}

interface OrganizationRow {
  id: string;
  name: string;
  slug: string;
  created_at: string;
}

interface BrandRow {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  industry: string | null;
  website_url: string | null;
  logo_url: string | null;
  voice_guidelines: string | null;
  collaboration_terms: string | null;
  created_at: string;
}

function mapOrganizationRow(row: OrganizationRow): Organization {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    createdAt: row.created_at,
  };
}

function mapBrandRow(row: BrandRow): Brand {
  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    slug: row.slug,
    industry: row.industry ?? undefined,
    websiteUrl: row.website_url ?? undefined,
    logoUrl: row.logo_url ?? undefined,
    voiceGuidelines: row.voice_guidelines ?? undefined,
    collaborationTerms: row.collaboration_terms ?? undefined,
    createdAt: row.created_at,
  };
}

function resolveActiveBrandId(
  brands: Brand[],
  cookieValue: string | undefined
): string | null {
  if (brands.length === 0) {
    return null;
  }

  if (cookieValue) {
    const matched = brands.find(
      (brand) => brand.id === cookieValue || brand.slug === cookieValue
    );
    if (matched) {
      return matched.id;
    }
  }

  return brands[0].id;
}

/**
 * Fetches the authenticated administrator's organization, brands, and active
 * workspace selection using the server-side Supabase client under RLS.
 */
export const getWorkspaceContext = cache(
  async (): Promise<WorkspaceContextResult> => {
    const session = await verifyAdminSession();

    if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
      return {
        organization: null,
        brands: [],
        activeBrandId: null,
        error: session.error || "Administrator authentication required.",
      };
    }

    try {
      const supabase = await createClient();

      const [orgRes, brandsRes, cookieStore] = await Promise.all([
        supabase
          .from("organizations")
          .select("id, name, slug, created_at")
          .eq("id", session.organizationId)
          .maybeSingle<OrganizationRow>(),
        supabase
          .from("brands")
          .select(
            "id, organization_id, name, slug, industry, website_url, logo_url, voice_guidelines, collaboration_terms, created_at"
          )
          .eq("organization_id", session.organizationId)
          .order("name", { ascending: true })
          .returns<BrandRow[]>(),
        cookies(),
      ]);

      if (orgRes.error) {
        return {
          organization: null,
          brands: [],
          activeBrandId: null,
          error: orgRes.error.message,
        };
      }

      if (brandsRes.error) {
        return {
          organization: orgRes.data ? mapOrganizationRow(orgRes.data) : null,
          brands: [],
          activeBrandId: null,
          error: brandsRes.error.message,
        };
      }

      const brands = (brandsRes.data ?? []).map(mapBrandRow);
      const activeBrandCookie = cookieStore.get(ACTIVE_BRAND_COOKIE)?.value;

      return {
        organization: orgRes.data ? mapOrganizationRow(orgRes.data) : null,
        brands,
        activeBrandId: resolveActiveBrandId(brands, activeBrandCookie),
      };
    } catch (err) {
      return {
        organization: null,
        brands: [],
        activeBrandId: null,
        error:
          err instanceof Error
            ? err.message
            : "Failed to load organization workspace.",
      };
    }
  }
);

/**
 * Fetches brands for the authenticated administrator's organization along with
 * real associated campaign counts from public.campaigns.
 */
export const getBrandsWithCampaignCounts = cache(
  async (): Promise<BrandsWithStatsResult> => {
    const session = await verifyAdminSession();

    if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
      return {
        brands: [],
        activeBrandId: null,
        error: session.error || "Administrator authentication required.",
      };
    }

    try {
      const workspace = await getWorkspaceContext();
      if (workspace.error) {
        return {
          brands: [],
          activeBrandId: null,
          error: workspace.error,
        };
      }

      const supabase = await createClient();
      const { data: campaigns, error: campaignsError } = await supabase
        .from("campaigns")
        .select("brand_id")
        .eq("organization_id", session.organizationId)
        .returns<Array<{ brand_id: string }>>();

      if (campaignsError) {
        return {
          brands: [],
          activeBrandId: workspace.activeBrandId,
          error: campaignsError.message,
        };
      }

      const countsByBrand = new Map<string, number>();
      for (const row of campaigns ?? []) {
        countsByBrand.set(row.brand_id, (countsByBrand.get(row.brand_id) ?? 0) + 1);
      }

      const brands: BrandWorkspaceSummary[] = workspace.brands.map((brand) => ({
        ...brand,
        campaignCount: countsByBrand.get(brand.id) ?? 0,
      }));

      return {
        brands,
        activeBrandId: workspace.activeBrandId,
      };
    } catch (err) {
      return {
        brands: [],
        activeBrandId: null,
        error:
          err instanceof Error
            ? err.message
            : "Failed to load brand workspaces.",
      };
    }
  }
);
