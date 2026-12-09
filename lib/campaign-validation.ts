import type { Brand, CampaignStatus } from "../types";

export const CANONICAL_CAMPAIGN_STATUSES: readonly CampaignStatus[] = [
  "draft",
  "active",
  "paused",
  "completed",
] as const;

export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatus, string> = {
  draft: "Draft",
  active: "Active",
  paused: "Paused",
  completed: "Completed",
};

export interface CampaignInputPayload {
  brandId: string;
  name: string;
  description?: string | null;
  status: string;
  budget?: string | number | null;
  startDate?: string | null;
  endDate?: string | null;
}

export interface ValidatedCampaignPayload {
  brandId: string;
  name: string;
  description: string | null;
  status: CampaignStatus;
  budget: number | null;
  startDate: string | null;
  endDate: string | null;
}

export interface BrandProfileInputPayload {
  industry?: string | null;
  websiteUrl?: string | null;
  voiceGuidelines?: string | null;
  collaborationTerms?: string | null;
}

export interface CreateBrandInputPayload {
  name: string;
  industry?: string | null;
  websiteUrl?: string | null;
}

export interface ValidatedCreateBrandPayload {
  name: string;
  slug: string;
  industry: string | null;
  websiteUrl: string | null;
}

export interface ValidatedBrandProfilePayload {
  industry: string | null;
  websiteUrl: string | null;
  voiceGuidelines: string | null;
  collaborationTerms: string | null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isCampaignStatus(value: string): value is CampaignStatus {
  return (CANONICAL_CAMPAIGN_STATUSES as readonly string[]).includes(value);
}

function parseOptionalIsoDate(
  raw: string | null | undefined,
  fieldLabel: string
): { ok: true; value: string | null } | { ok: false; error: string } {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    return { ok: true, value: null };
  }

  if (!ISO_DATE_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: `${fieldLabel} must be in YYYY-MM-DD format.`,
    };
  }

  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== trimmed
  ) {
    return {
      ok: false,
      error: `${fieldLabel} is not a valid calendar date.`,
    };
  }

  return { ok: true, value: trimmed };
}

/**
 * Validates campaign inputs strictly against v4.2 public.campaigns constraints:
 * non-empty name (max 255), canonical campaign_status, non-negative NUMERIC(12,2) budget,
 * and check_campaign_dates (end_date >= start_date).
 */
export function validateCampaignPayload(
  input: CampaignInputPayload
): { ok: true; data: ValidatedCampaignPayload } | { ok: false; error: string } {
  const brandId = input.brandId?.trim() ?? "";
  if (!UUID_REGEX.test(brandId)) {
    return { ok: false, error: "Please select a valid brand workspace." };
  }

  const name = input.name?.trim() ?? "";
  if (!name) {
    return { ok: false, error: "Campaign name is required." };
  }
  if (name.length > 255) {
    return {
      ok: false,
      error: "Campaign name must be 255 characters or fewer.",
    };
  }

  const statusRaw = input.status?.trim() ?? "";
  if (!isCampaignStatus(statusRaw)) {
    return {
      ok: false,
      error: "Invalid campaign status selected.",
    };
  }

  let budget: number | null = null;
  if (
    input.budget !== null &&
    input.budget !== undefined &&
    String(input.budget).trim() !== ""
  ) {
    const parsedBudget = Number(String(input.budget).replace(/,/g, "").trim());
    if (!Number.isFinite(parsedBudget) || parsedBudget < 0) {
      return {
        ok: false,
        error: "Budget must be a valid non-negative number.",
      };
    }
    if (parsedBudget > 9_999_999_999.99) {
      return {
        ok: false,
        error: "Budget exceeds maximum allowed limit.",
      };
    }
    budget = Math.round(parsedBudget * 100) / 100;
  }

  const startRes = parseOptionalIsoDate(input.startDate, "Start date");
  if (!startRes.ok) return startRes;

  const endRes = parseOptionalIsoDate(input.endDate, "End date");
  if (!endRes.ok) return endRes;

  if (startRes.value && endRes.value && endRes.value < startRes.value) {
    return {
      ok: false,
      error: "End date must be on or after the start date.",
    };
  }

  const description = input.description?.trim() || null;
  if (description && description.length > 5000) {
    return {
      ok: false,
      error: "Description must be 5,000 characters or fewer.",
    };
  }

  return {
    ok: true,
    data: {
      brandId,
      name,
      description,
      status: statusRaw,
      budget,
      startDate: startRes.value,
      endDate: endRes.value,
    },
  };
}

/**
 * Validates editable brand profile fields (industry, website URL, voice guidelines,
 * collaboration terms) without allowing organization/slug tampering.
 */
export function validateBrandProfilePayload(
  input: BrandProfileInputPayload
): { ok: true; data: ValidatedBrandProfilePayload } | { ok: false; error: string } {
  const industry = input.industry?.trim() || null;
  if (industry && industry.length > 100) {
    return { ok: false, error: "Industry must be 100 characters or fewer." };
  }

  const rawWebsite = input.websiteUrl?.trim() || null;
  let websiteUrl: string | null = null;
  if (rawWebsite) {
    try {
      const parsed = new URL(rawWebsite);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return {
          ok: false,
          error: "Brand website URL must start with https:// or http://.",
        };
      }
      websiteUrl = parsed.toString();
    } catch {
      return {
        ok: false,
        error: "Please enter a valid brand website URL (e.g. https://example.com).",
      };
    }
  }

  const voiceGuidelines = input.voiceGuidelines?.trim() || null;
  if (voiceGuidelines && voiceGuidelines.length > 4000) {
    return {
      ok: false,
      error: "Voice guidelines must be 4,000 characters or fewer.",
    };
  }

  const collaborationTerms = input.collaborationTerms?.trim() || null;
  if (collaborationTerms && collaborationTerms.length > 4000) {
    return {
      ok: false,
      error: "Collaboration terms must be 4,000 characters or fewer.",
    };
  }

  return {
    ok: true,
    data: {
      industry,
      websiteUrl,
      voiceGuidelines,
      collaborationTerms,
    },
  };
}

export type BrandSummaryMap = ReadonlyMap<string, Pick<Brand, "id" | "name">>;

/**
 * Generates an internal URL-safe slug matching the DB check constraint `^[a-z0-9-]+$`.
 */
export function generateBrandSlug(name: string): string {
  const normalized = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "brand";
}

/**
 * Validates input payload for creating a new client brand workspace.
 */
export function validateCreateBrandPayload(
  input: CreateBrandInputPayload
): { ok: true; data: ValidatedCreateBrandPayload } | { ok: false; error: string } {
  const name = input.name?.trim() || "";
  if (!name) {
    return { ok: false, error: "Brand name is required." };
  }
  if (name.length > 255) {
    return { ok: false, error: "Brand name must be 255 characters or fewer." };
  }

  const slug = generateBrandSlug(name);
  if (!/^[a-z0-9-]+$/.test(slug) || slug.length > 240) {
    return {
      ok: false,
      error: "Brand name must contain alphanumeric characters.",
    };
  }

  const industry = input.industry?.trim() || null;
  if (industry && industry.length > 100) {
    return { ok: false, error: "Industry must be 100 characters or fewer." };
  }

  const rawWebsite = input.websiteUrl?.trim() || null;
  let websiteUrl: string | null = null;
  if (rawWebsite) {
    try {
      const parsed = new URL(rawWebsite);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return {
          ok: false,
          error: "Brand website URL must start with https:// or http://.",
        };
      }
      websiteUrl = parsed.toString();
    } catch {
      return {
        ok: false,
        error: "Please enter a valid brand website URL (e.g. https://example.com).",
      };
    }
  }

  return {
    ok: true,
    data: {
      name,
      slug,
      industry,
      websiteUrl,
    },
  };
}
