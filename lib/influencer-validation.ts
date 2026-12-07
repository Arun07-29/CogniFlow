import type { BrandInfluencerStatus } from "../types";

const NORMALIZED_HANDLE_REGEX = /^[a-z0-9._]{1,30}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const BRAND_INFLUENCER_STATUSES: readonly BrandInfluencerStatus[] = [
  "active",
  "vetted",
  "on_hold",
  "archived",
] as const;

export interface InfluencerInputPayload {
  name: string;
  handle: string;
  profileUrl?: string | null;
  niche?: string | null;
  location?: string | null;
  email?: string | null;
  followerCount?: number | string | null;
  avgLikes?: number | string | null;
  avgComments?: number | string | null;
  engagementRate?: number | string | null;
  metricsSource?: string | null;
  metricsNotes?: string | null;
  generalNotes?: string | null;
}

export interface ValidatedInfluencerPayload {
  name: string;
  handle: string;
  normalizedHandle: string;
  profileUrl: string;
  niche: string | null;
  location: string | null;
  email: string | null;
  followerCount: number | null;
  avgLikes: number | null;
  avgComments: number | null;
  engagementRate: number | null;
  metricsSource: string | null;
  metricsNotes: string | null;
  generalNotes: string | null;
}

export interface BrandAssignmentInput {
  brandId: string;
  status?: BrandInfluencerStatus;
  fitScore?: number | string | null;
  fitRationale?: string | null;
  internalNotes?: string | null;
}

export interface ValidatedBrandAssignment {
  brandId: string;
  status: BrandInfluencerStatus;
  fitScore: number | null;
  fitRationale: string | null;
  internalNotes: string | null;
}

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test((value || "").trim());
}

/**
 * Normalizes and strictly validates an Instagram handle against the v4.2 schema
 * constraint (`normalized_handle ~ '^[a-z0-9._]{1,30}$'`).
 */
export function validateAndNormalizeHandle(rawHandle: string): ValidationResult<{
  normalizedHandle: string;
  displayHandle: string;
}> {
  const trimmed = (rawHandle || "").trim();
  if (!trimmed) {
    return { ok: false, error: "Instagram handle is required." };
  }

  let candidate = trimmed;

  // Support pasting an Instagram profile URL into the handle input cleanly.
  if (/^https?:\/\//i.test(candidate)) {
    try {
      const parsed = new URL(candidate);
      if (
        parsed.hostname === "instagram.com" ||
        parsed.hostname === "www.instagram.com"
      ) {
        const firstSegment = parsed.pathname
          .split("/")
          .filter(Boolean)[0];
        candidate = firstSegment ?? "";
      }
    } catch {
      return { ok: false, error: "Invalid Instagram handle or URL." };
    }
  }

  const normalizedHandle = candidate.replace(/^@+/, "").toLowerCase();

  if (!NORMALIZED_HANDLE_REGEX.test(normalizedHandle)) {
    return {
      ok: false,
      error:
        "Instagram handle must be 1–30 characters using only letters, numbers, periods, and underscores.",
    };
  }

  return {
    ok: true,
    data: {
      normalizedHandle,
      displayHandle: `@${normalizedHandle}`,
    },
  };
}

/**
 * Validates an optional Instagram profile URL and falls back to the canonical
 * HTTPS URL derived from the normalized handle when omitted.
 */
export function validateInstagramProfileUrl(
  rawUrl: string | null | undefined,
  normalizedHandle: string
): ValidationResult<string> {
  const trimmed = (rawUrl ?? "").trim();
  if (!trimmed) {
    return {
      ok: true,
      data: `https://instagram.com/${normalizedHandle}`,
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== "https:" ||
      (parsed.hostname !== "instagram.com" &&
        parsed.hostname !== "www.instagram.com")
    ) {
      return {
        ok: false,
        error:
          "Profile URL must be a valid https://instagram.com/... or https://www.instagram.com/... link.",
      };
    }

    return { ok: true, data: parsed.toString() };
  } catch {
    return {
      ok: false,
      error:
        "Profile URL must be a valid HTTPS Instagram URL (or leave blank to auto-generate).",
    };
  }
}

function normalizeOptionalString(
  rawValue: string | null | undefined,
  maxLength: number | null,
  fieldLabel: string
): ValidationResult<string | null> {
  const trimmed = (rawValue ?? "").trim();
  if (!trimmed) {
    return { ok: true, data: null };
  }
  if (maxLength !== null && trimmed.length > maxLength) {
    return {
      ok: false,
      error: `${fieldLabel} must be ${maxLength} characters or fewer.`,
    };
  }
  return { ok: true, data: trimmed };
}

function parseNullableNonNegativeInt(
  rawValue: number | string | null | undefined,
  fieldLabel: string
): ValidationResult<number | null> {
  if (rawValue === null || rawValue === undefined) {
    return { ok: true, data: null };
  }
  const str = typeof rawValue === "number" ? String(rawValue) : rawValue.trim();
  if (!str) {
    return { ok: true, data: null };
  }

  const parsed = Number(str);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
    return {
      ok: false,
      error: `${fieldLabel} must be a whole number greater than or equal to 0.`,
    };
  }
  if (!Number.isSafeInteger(parsed)) {
    return {
      ok: false,
      error: `${fieldLabel} exceeds the supported integer range.`,
    };
  }
  return { ok: true, data: parsed };
}

function parseNullableEngagementRate(
  rawValue: number | string | null | undefined
): ValidationResult<number | null> {
  if (rawValue === null || rawValue === undefined) {
    return { ok: true, data: null };
  }
  const str = typeof rawValue === "number" ? String(rawValue) : rawValue.trim();
  if (!str) {
    return { ok: true, data: null };
  }

  const parsed = Number(str);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    return {
      ok: false,
      error: "Engagement rate must be a percentage between 0 and 100.",
    };
  }

  // Matches NUMERIC(6,3) precision in public.influencers
  const rounded = Math.round(parsed * 1000) / 1000;
  return { ok: true, data: rounded };
}

export function parseNullableFitScore(
  rawValue: number | string | null | undefined
): ValidationResult<number | null> {
  if (rawValue === null || rawValue === undefined) {
    return { ok: true, data: null };
  }
  const str = typeof rawValue === "number" ? String(rawValue) : rawValue.trim();
  if (!str) {
    return { ok: true, data: null };
  }

  const parsed = Number(str);
  if (
    !Number.isFinite(parsed) ||
    !Number.isInteger(parsed) ||
    parsed < 1 ||
    parsed > 100
  ) {
    return {
      ok: false,
      error: "Fit score must be a whole number between 1 and 100.",
    };
  }
  return { ok: true, data: parsed };
}

export function validateInfluencerPayload(
  input: InfluencerInputPayload
): ValidationResult<ValidatedInfluencerPayload> {
  const name = (input.name || "").trim();
  if (!name) {
    return { ok: false, error: "Influencer name is required." };
  }
  if (name.length > 255) {
    return { ok: false, error: "Influencer name must be 255 characters or fewer." };
  }

  const handleResult = validateAndNormalizeHandle(input.handle);
  if (!handleResult.ok) {
    return handleResult;
  }

  const urlResult = validateInstagramProfileUrl(
    input.profileUrl,
    handleResult.data.normalizedHandle
  );
  if (!urlResult.ok) {
    return urlResult;
  }

  const nicheResult = normalizeOptionalString(input.niche, 100, "Niche");
  if (!nicheResult.ok) return nicheResult;

  const locationResult = normalizeOptionalString(input.location, 150, "Location");
  if (!locationResult.ok) return locationResult;

  const emailResult = normalizeOptionalString(input.email, 255, "Email");
  if (!emailResult.ok) return emailResult;
  if (emailResult.data && !EMAIL_REGEX.test(emailResult.data)) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  const followerResult = parseNullableNonNegativeInt(
    input.followerCount,
    "Follower count"
  );
  if (!followerResult.ok) return followerResult;

  const avgLikesResult = parseNullableNonNegativeInt(
    input.avgLikes,
    "Average likes"
  );
  if (!avgLikesResult.ok) return avgLikesResult;

  const avgCommentsResult = parseNullableNonNegativeInt(
    input.avgComments,
    "Average comments"
  );
  if (!avgCommentsResult.ok) return avgCommentsResult;

  const engagementResult = parseNullableEngagementRate(input.engagementRate);
  if (!engagementResult.ok) return engagementResult;

  const metricsSourceResult = normalizeOptionalString(
    input.metricsSource,
    100,
    "Metrics source"
  );
  if (!metricsSourceResult.ok) return metricsSourceResult;

  const metricsNotesResult = normalizeOptionalString(
    input.metricsNotes,
    null,
    "Metrics notes"
  );
  if (!metricsNotesResult.ok) return metricsNotesResult;

  const generalNotesResult = normalizeOptionalString(
    input.generalNotes,
    null,
    "General notes"
  );
  if (!generalNotesResult.ok) return generalNotesResult;

  return {
    ok: true,
    data: {
      name,
      handle: handleResult.data.displayHandle,
      normalizedHandle: handleResult.data.normalizedHandle,
      profileUrl: urlResult.data,
      niche: nicheResult.data,
      location: locationResult.data,
      email: emailResult.data,
      followerCount: followerResult.data,
      avgLikes: avgLikesResult.data,
      avgComments: avgCommentsResult.data,
      engagementRate: engagementResult.data,
      metricsSource: metricsSourceResult.data,
      metricsNotes: metricsNotesResult.data,
      generalNotes: generalNotesResult.data,
    },
  };
}

export function validateBrandAssignmentInput(
  input: BrandAssignmentInput
): ValidationResult<ValidatedBrandAssignment> {
  const brandId = (input.brandId || "").trim();
  if (!isValidUuid(brandId)) {
    return { ok: false, error: "Invalid brand workspace identifier." };
  }

  const status: BrandInfluencerStatus = input.status ?? "active";
  if (!BRAND_INFLUENCER_STATUSES.includes(status)) {
    return { ok: false, error: "Invalid brand relationship status." };
  }

  const fitScoreResult = parseNullableFitScore(input.fitScore);
  if (!fitScoreResult.ok) return fitScoreResult;

  const fitRationaleResult = normalizeOptionalString(
    input.fitRationale,
    null,
    "Fit rationale"
  );
  if (!fitRationaleResult.ok) return fitRationaleResult;

  const internalNotesResult = normalizeOptionalString(
    input.internalNotes,
    null,
    "Internal notes"
  );
  if (!internalNotesResult.ok) return internalNotesResult;

  return {
    ok: true,
    data: {
      brandId,
      status,
      fitScore: fitScoreResult.data,
      fitRationale: fitRationaleResult.data,
      internalNotes: internalNotesResult.data,
    },
  };
}
