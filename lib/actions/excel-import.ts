"use server";

import { revalidatePath } from "next/cache";
import { verifyAdminSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  autoDetectColumnMapping,
  canProgressOutreachStatus,
  evaluateImportRows,
  parseExcelBuffer,
  type ExcelColumnHeader,
  type ValidatedImportRow,
} from "@/lib/excel-import";
import { isCanonicalOutreachStatus } from "@/lib/outreach-validation";
import {
  isValidUuid,
  validateBrandAssignmentInput,
  validateInfluencerPayload,
} from "@/lib/influencer-validation";
import type {
  CanonicalOutreachStatus,
  ExcelOutreachDetectionState,
  ExcelPreviewSummary,
  ImportColumnMapping,
  ImportExecutionReport,
  ImportIssueEntry,
  ImportJobErrorLog,
} from "@/types";

const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface InspectExcelResult {
  success: boolean;
  fileName?: string;
  sheetNames?: string[];
  selectedSheet?: string;
  headers?: ExcelColumnHeader[];
  mapping?: ImportColumnMapping;
  preview?: ExcelPreviewSummary;
  error?: string;
}

export interface ExecuteExcelResult {
  success: boolean;
  report?: ImportExecutionReport;
  error?: string;
}

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

function parseMappingJson(
  rawJson: FormDataEntryValue | null,
  headers: ExcelColumnHeader[],
  rows?: Parameters<typeof autoDetectColumnMapping>[1]
): ImportColumnMapping {
  const auto = autoDetectColumnMapping(headers, rows);

  if (typeof rawJson === "string" && rawJson.trim()) {
    try {
      const parsed = JSON.parse(rawJson) as Partial<ImportColumnMapping>;
      const validKeys = new Set(headers.map((h) => h.key));
      const pick = (key: string | null | undefined): string | null =>
        key && validKeys.has(key) ? key : null;
      const pickWithAuto = (
        val: string | null | undefined,
        fallback: string | null
      ): string | null => (val === null ? null : val === undefined ? fallback : pick(val));

      return {
        name: pick(parsed.name) ?? auto.name,
        handle: pick(parsed.handle) ?? auto.handle,
        profileUrl: pickWithAuto(parsed.profileUrl, auto.profileUrl),
        niche: parsed.niche === null ? null : pick(parsed.niche),
        location: parsed.location === null ? null : pick(parsed.location),
        email: parsed.email === null ? null : pick(parsed.email),
        followerCount:
          parsed.followerCount === null ? null : pick(parsed.followerCount),
        avgLikes: parsed.avgLikes === null ? null : pick(parsed.avgLikes),
        avgComments:
          parsed.avgComments === null ? null : pick(parsed.avgComments),
        engagementRate:
          parsed.engagementRate === null ? null : pick(parsed.engagementRate),
        metricsSource:
          parsed.metricsSource === null ? null : pick(parsed.metricsSource),
        generalNotes:
          parsed.generalNotes === null ? null : pick(parsed.generalNotes),
        internalNotes:
          parsed.internalNotes === null ? null : pick(parsed.internalNotes),
        fitScore: parsed.fitScore === null ? null : pick(parsed.fitScore),
        outreachStatus: pickWithAuto(parsed.outreachStatus, auto.outreachStatus),
        outreachSent: pickWithAuto(parsed.outreachSent, auto.outreachSent),
        outreachSeen: pickWithAuto(parsed.outreachSeen, auto.outreachSeen),
        outreachReplied: pickWithAuto(parsed.outreachReplied, auto.outreachReplied),
        outreachInterested: pickWithAuto(parsed.outreachInterested, auto.outreachInterested),
        outreachNotInterested: pickWithAuto(
          parsed.outreachNotInterested,
          auto.outreachNotInterested
        ),
        outreachFollowUp: pickWithAuto(parsed.outreachFollowUp, auto.outreachFollowUp),
        outreachCollaborating: pickWithAuto(
          parsed.outreachCollaborating,
          auto.outreachCollaborating
        ),
      };
    } catch {
      // Fallback to auto-detection if malformed mapping JSON is sent
    }
  }

  return auto;
}

function parseStatusOverridesJson(
  rawJson: FormDataEntryValue | null
): Map<number, CanonicalOutreachStatus> {
  const overrides = new Map<number, CanonicalOutreachStatus>();
  if (typeof rawJson !== "string" || !rawJson.trim()) {
    return overrides;
  }

  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      for (const [rowKey, statusVal] of Object.entries(parsed)) {
        const rowNumber = Number(rowKey);
        if (
          Number.isInteger(rowNumber) &&
          rowNumber > 0 &&
          typeof statusVal === "string" &&
          isCanonicalOutreachStatus(statusVal)
        ) {
          overrides.set(rowNumber, statusVal);
        }
      }
    }
  } catch {
    // Ignore malformed override JSON
  }

  return overrides;
}

async function validateUploadedFile(
  entry: FormDataEntryValue | null
): Promise<{ ok: true; file: File } | { ok: false; error: string }> {
  if (!(entry instanceof File) || entry.size === 0) {
    return { ok: false, error: "Please select a valid .xlsx Excel workbook." };
  }

  const lowerName = entry.name.toLowerCase();
  if (!lowerName.endsWith(".xlsx")) {
    return {
      ok: false,
      error: "Only .xlsx Excel workbooks are supported for import.",
    };
  }

  if (entry.size > MAX_IMPORT_FILE_BYTES) {
    return {
      ok: false,
      error: "Workbook size exceeds the 5 MB upload limit.",
    };
  }

  return { ok: true, file: entry };
}

async function loadExistingCatalogMaps(
  supabase: SupabaseServerClient,
  organizationId: string,
  brandId: string
): Promise<
  | {
      ok: true;
      influencersByHandle: Map<string, string>;
      brandInfluencerIds: Set<string>;
      outreachByInfluencerId: Map<
        string,
        { id: string; status: CanonicalOutreachStatus }
      >;
      outreachStatusByInfluencerId: Map<string, CanonicalOutreachStatus>;
    }
  | { ok: false; error: string }
> {
  const [influencersRes, brandLinksRes, outreachRes] = await Promise.all([
    supabase
      .from("influencers")
      .select("id, normalized_handle")
      .eq("organization_id", organizationId)
      .returns<Array<{ id: string; normalized_handle: string }>>(),
    supabase
      .from("brand_influencers")
      .select("influencer_id")
      .eq("organization_id", organizationId)
      .eq("brand_id", brandId)
      .returns<Array<{ influencer_id: string }>>(),
    supabase
      .from("outreach_records")
      .select("id, influencer_id, status")
      .eq("organization_id", organizationId)
      .eq("brand_id", brandId)
      .returns<
        Array<{ id: string; influencer_id: string; status: CanonicalOutreachStatus }>
      >(),
  ]);

  if (influencersRes.error) {
    return { ok: false, error: influencersRes.error.message };
  }
  if (brandLinksRes.error) {
    return { ok: false, error: brandLinksRes.error.message };
  }
  if (outreachRes.error) {
    return { ok: false, error: outreachRes.error.message };
  }

  const influencersByHandle = new Map<string, string>();
  for (const row of influencersRes.data ?? []) {
    influencersByHandle.set(row.normalized_handle, row.id);
  }

  const brandInfluencerIds = new Set<string>();
  for (const row of brandLinksRes.data ?? []) {
    brandInfluencerIds.add(row.influencer_id);
  }

  const outreachByInfluencerId = new Map<
    string,
    { id: string; status: CanonicalOutreachStatus }
  >();
  const outreachStatusByInfluencerId = new Map<string, CanonicalOutreachStatus>();
  for (const row of outreachRes.data ?? []) {
    outreachByInfluencerId.set(row.influencer_id, {
      id: row.id,
      status: row.status,
    });
    outreachStatusByInfluencerId.set(row.influencer_id, row.status);
  }

  return {
    ok: true,
    influencersByHandle,
    brandInfluencerIds,
    outreachByInfluencerId,
    outreachStatusByInfluencerId,
  };
}

/**
 * Parses an uploaded .xlsx file on the server, detects worksheets & headers,
 * and validates rows against v4.2 constraints + existing organization records
 * WITHOUT modifying any database tables.
 */
export async function inspectExcelImportAction(
  formData: FormData
): Promise<InspectExcelResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  const fileCheck = await validateUploadedFile(formData.get("file"));
  if (!fileCheck.ok) {
    return { success: false, error: fileCheck.error };
  }

  const targetBrandId = String(formData.get("targetBrandId") ?? "").trim();
  if (!isValidUuid(targetBrandId)) {
    return { success: false, error: "Please select a valid target brand." };
  }

  try {
    const supabase = await createClient();

    // Verify target brand belongs to the authenticated organization
    const { data: brand, error: brandError } = await supabase
      .from("brands")
      .select("id")
      .eq("id", targetBrandId)
      .eq("organization_id", session.organizationId)
      .maybeSingle<{ id: string }>();

    if (brandError || !brand) {
      return {
        success: false,
        error:
          brandError?.message ||
          "Selected brand does not belong to your organization.",
      };
    }

    const arrayBuffer = await fileCheck.file.arrayBuffer();
    const workbook = await parseExcelBuffer(arrayBuffer);

    if (workbook.sheetNames.length === 0) {
      return {
        success: false,
        error: "No non-empty worksheets were found in this workbook.",
      };
    }

    const requestedSheet = String(formData.get("sheetName") ?? "").trim();
    const selectedSheet =
      requestedSheet && workbook.worksheets[requestedSheet]
        ? requestedSheet
        : workbook.sheetNames[0];

    const worksheet = workbook.worksheets[selectedSheet];
    const mapping = parseMappingJson(
      formData.get("mappingJson"),
      worksheet.headers,
      worksheet.rows
    );
    const manualStatusOverrides = parseStatusOverridesJson(
      formData.get("statusOverridesJson")
    );

    const existingMaps = await loadExistingCatalogMaps(
      supabase,
      session.organizationId,
      targetBrandId
    );
    if (!existingMaps.ok) {
      return { success: false, error: existingMaps.error };
    }

    const { summary } = evaluateImportRows(
      worksheet.rows,
      mapping,
      targetBrandId,
      existingMaps.influencersByHandle,
      existingMaps.brandInfluencerIds,
      { validateInfluencerPayload, validateBrandAssignmentInput },
      {
        headers: worksheet.headers,
        existingOutreachByInfluencerId: existingMaps.outreachStatusByInfluencerId,
        manualStatusOverrides,
      }
    );

    return {
      success: true,
      fileName: fileCheck.file.name,
      sheetNames: workbook.sheetNames,
      selectedSheet,
      headers: worksheet.headers,
      mapping,
      preview: summary,
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? `Failed to parse Excel workbook: ${err.message}`
          : "Failed to parse Excel workbook.",
    };
  }
}

async function upsertImportedOutreachRecord(
  supabase: SupabaseServerClient,
  organizationId: string,
  adminUserId: string,
  brandId: string,
  influencerId: string,
  brandInfluencerId: string,
  targetStatus: CanonicalOutreachStatus,
  detectionState: ExcelOutreachDetectionState
): Promise<
  | { ok: true; action: "inserted" | "updated" | "unchanged"; finalStatus: CanonicalOutreachStatus }
  | { ok: false; error: string }
> {
  const { data: existingOutreach, error: lookupError } = await supabase
    .from("outreach_records")
    .select("id, status")
    .eq("organization_id", organizationId)
    .eq("brand_id", brandId)
    .eq("influencer_id", influencerId)
    .maybeSingle<{ id: string; status: CanonicalOutreachStatus }>();

  if (lookupError) {
    return { ok: false, error: lookupError.message };
  }

  const canApplyDetectedStatus =
    detectionState === "detected" || detectionState === "manual_override";

  if (existingOutreach) {
    if (
      canApplyDetectedStatus &&
      canProgressOutreachStatus(existingOutreach.status, targetStatus)
    ) {
      // Triggers enforce_outreach_status_actor_trigger and audit_outreach_status_trigger
      // automatically set status_updated_by, status_updated_at, and audit_logs.
      const { error: updateError } = await supabase
        .from("outreach_records")
        .update({ status: targetStatus })
        .eq("id", existingOutreach.id)
        .eq("organization_id", organizationId);

      if (updateError) {
        return { ok: false, error: updateError.message };
      }

      return { ok: true, action: "updated", finalStatus: targetStatus };
    }

    return { ok: true, action: "unchanged", finalStatus: existingOutreach.status };
  }

  const initialStatus: CanonicalOutreachStatus = canApplyDetectedStatus
    ? targetStatus
    : "not_contacted";

  const { error: insertError } = await supabase.from("outreach_records").insert({
    organization_id: organizationId,
    brand_id: brandId,
    influencer_id: influencerId,
    brand_influencer_id: brandInfluencerId,
    status: initialStatus,
    status_updated_by: adminUserId,
  });

  if (insertError && insertError.code !== "23505") {
    return { ok: false, error: insertError.message };
  }

  return { ok: true, action: "inserted", finalStatus: initialStatus };
}

/**
 * Executes a confirmed Excel import into Supabase (influencers, brand_influencers,
 * outreach_records, and import_jobs) idempotently without overwriting existing
 * influencer profiles, brand associations, or outreach statuses.
 */
export async function executeExcelImportAction(
  formData: FormData
): Promise<ExecuteExcelResult> {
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

  const confirmed = String(formData.get("confirmed") ?? "") === "true";
  if (!confirmed) {
    return {
      success: false,
      error: "Administrator confirmation is required before running the import.",
    };
  }

  const fileCheck = await validateUploadedFile(formData.get("file"));
  if (!fileCheck.ok) {
    return { success: false, error: fileCheck.error };
  }

  const targetBrandId = String(formData.get("targetBrandId") ?? "").trim();
  if (!isValidUuid(targetBrandId)) {
    return { success: false, error: "Invalid target brand identifier." };
  }

  const supabase = await createClient();
  let importJobId: string | null = null;
  const safeFileName = fileCheck.file.name.slice(0, 255);

  try {
    // 1. Validate brand ownership
    const { data: brand, error: brandError } = await supabase
      .from("brands")
      .select("id, name")
      .eq("id", targetBrandId)
      .eq("organization_id", session.organizationId)
      .maybeSingle<{ id: string; name: string }>();

    if (brandError || !brand) {
      return {
        success: false,
        error:
          brandError?.message ||
          "Selected brand does not belong to your organization.",
      };
    }

    // 2. Re-parse & validate server-side
    const arrayBuffer = await fileCheck.file.arrayBuffer();
    const workbook = await parseExcelBuffer(arrayBuffer);

    const requestedSheet = String(formData.get("sheetName") ?? "").trim();
    if (!requestedSheet || !workbook.worksheets[requestedSheet]) {
      return {
        success: false,
        error: "Selected worksheet was not found in the workbook.",
      };
    }

    const worksheet = workbook.worksheets[requestedSheet];
    const mapping = parseMappingJson(
      formData.get("mappingJson"),
      worksheet.headers,
      worksheet.rows
    );
    const manualStatusOverrides = parseStatusOverridesJson(
      formData.get("statusOverridesJson")
    );

    if (!mapping.name || !mapping.handle) {
      return {
        success: false,
        error: "Both Creator Name and Instagram Handle columns must be mapped.",
      };
    }

    const existingMaps = await loadExistingCatalogMaps(
      supabase,
      session.organizationId,
      targetBrandId
    );
    if (!existingMaps.ok) {
      return { success: false, error: existingMaps.error };
    }

    const { evaluatedRows } = evaluateImportRows(
      worksheet.rows,
      mapping,
      targetBrandId,
      existingMaps.influencersByHandle,
      existingMaps.brandInfluencerIds,
      { validateInfluencerPayload, validateBrandAssignmentInput },
      {
        headers: worksheet.headers,
        existingOutreachByInfluencerId: existingMaps.outreachStatusByInfluencerId,
        manualStatusOverrides,
      }
    );

    // 3. Create import_jobs record in 'processing' status
    const { data: jobRow, error: jobCreateError } = await supabase
      .from("import_jobs")
      .insert({
        organization_id: session.organizationId,
        brand_id: targetBrandId,
        file_name: safeFileName,
        total_rows: evaluatedRows.length,
        imported_rows: 0,
        duplicate_rows: 0,
        error_rows: 0,
        status: "processing",
        imported_by: session.user.id,
      })
      .select("id")
      .single<{ id: string }>();

    if (jobCreateError || !jobRow) {
      return {
        success: false,
        error:
          jobCreateError?.message ||
          "Failed to initialize import job record in Supabase.",
      };
    }
    importJobId = jobRow.id;

    let createdNewCount = 0;
    let linkedExistingCount = 0;
    let duplicateInFileCount = 0;
    let duplicateExistingBrandCount = 0;
    let errorRows = 0;
    let outreachStatusesImportedCount = 0;
    let existingStatusesUpdatedCount = 0;
    let manualReviewCount = 0;
    let noStatusInfoCount = 0;

    const outreachStatusCounts: Record<CanonicalOutreachStatus, number> = {
      not_contacted: 0,
      draft_ready: 0,
      sent: 0,
      seen: 0,
      replied: 0,
      interested: 0,
      not_interested: 0,
      follow_up_needed: 0,
      collaborating: 0,
    };

    const errors: ImportIssueEntry[] = [];
    const duplicates: ImportIssueEntry[] = [];
    const manualReviewItems: ImportIssueEntry[] = [];

    const recordError = (
      row: ValidatedImportRow,
      reason: string
    ) => {
      errorRows++;
      errors.push({
        rowNumber: row.rowNumber,
        name: row.rawName || "—",
        handle:
          row.influencerPayload?.normalizedHandle ?? (row.rawHandle || "—"),
        reason,
      });
    };

    const recordOutreachOutcome = (
      row: ValidatedImportRow,
      action: "inserted" | "updated" | "unchanged",
      finalStatus: CanonicalOutreachStatus
    ) => {
      outreachStatusCounts[finalStatus]++;
      if (row.outreachDetectionState === "review_required") {
        manualReviewCount++;
        manualReviewItems.push({
          rowNumber: row.rowNumber,
          name: row.rawName || "—",
          handle:
            row.influencerPayload?.normalizedHandle ?? (row.rawHandle || "—"),
          reason:
            row.outreachReason ||
            "Ambiguous or conflicting outreach cells — manual review required.",
        });
      } else if (row.outreachDetectionState === "no_status_info") {
        noStatusInfoCount++;
      } else if (action === "inserted") {
        outreachStatusesImportedCount++;
      } else if (action === "updated") {
        existingStatusesUpdatedCount++;
      }
    };

    const recordDuplicate = (
      row: ValidatedImportRow,
      reason: string,
      inFile: boolean
    ) => {
      if (inFile) {
        duplicateInFileCount++;
      } else {
        duplicateExistingBrandCount++;
      }
      duplicates.push({
        rowNumber: row.rowNumber,
        name: row.rawName || "—",
        handle:
          row.influencerPayload?.normalizedHandle ?? (row.rawHandle || "—"),
        reason,
      });
    };

    // 4. Process every row safely and idempotently without overwriting existing data
    for (const row of evaluatedRows) {
      if (row.classification === "invalid" || !row.influencerPayload || !row.brandAssignment) {
        recordError(row, row.reason || "Row failed schema validation.");
        continue;
      }

      if (row.classification === "duplicate_in_file") {
        recordDuplicate(
          row,
          row.reason || "Duplicate handle within workbook.",
          true
        );
        continue;
      }

      if (row.classification === "duplicate_existing_brand") {
        const existingInfluencerId = existingMaps.influencersByHandle.get(
          row.influencerPayload.normalizedHandle
        );
        const existingOutreach = existingInfluencerId
          ? existingMaps.outreachByInfluencerId.get(existingInfluencerId)
          : undefined;

        let finalAction: "updated" | "unchanged" = "unchanged";
        let finalStatus: CanonicalOutreachStatus =
          existingOutreach?.status ?? "not_contacted";

        if (
          existingOutreach &&
          (row.outreachDetectionState === "detected" ||
            row.outreachDetectionState === "manual_override") &&
          canProgressOutreachStatus(
            existingOutreach.status,
            row.detectedOutreachStatus
          )
        ) {
          const { error: statusUpdateError } = await supabase
            .from("outreach_records")
            .update({ status: row.detectedOutreachStatus })
            .eq("id", existingOutreach.id)
            .eq("organization_id", session.organizationId);

          if (statusUpdateError) {
            recordError(
              row,
              `Creator already linked, but updating outreach status failed: ${statusUpdateError.message}`
            );
            continue;
          }

          finalAction = "updated";
          finalStatus = row.detectedOutreachStatus;
          if (existingInfluencerId) {
            existingMaps.outreachByInfluencerId.set(existingInfluencerId, {
              id: existingOutreach.id,
              status: finalStatus,
            });
            existingMaps.outreachStatusByInfluencerId.set(
              existingInfluencerId,
              finalStatus
            );
          }
        }

        recordOutreachOutcome(row, finalAction, finalStatus);
        recordDuplicate(
          row,
          finalAction === "updated"
            ? `Creator already linked to this brand — updated outreach status to ${finalStatus.replaceAll("_", " ")}`
            : row.reason || "Creator is already linked to this brand.",
          false
        );
        continue;
      }

      const payload = row.influencerPayload;
      const assignment = row.brandAssignment;
      const existingInfluencerId = existingMaps.influencersByHandle.get(
        payload.normalizedHandle
      );

      // Case A: Existing organization influencer -> DO NOT overwrite profile; link to brand only if unlinked
      if (existingInfluencerId) {
        if (existingMaps.brandInfluencerIds.has(existingInfluencerId)) {
          recordDuplicate(
            row,
            "Creator is already linked to this brand.",
            false
          );
          continue;
        }

        const { data: insertedRel, error: relInsertError } = await supabase
          .from("brand_influencers")
          .insert({
            organization_id: session.organizationId,
            brand_id: targetBrandId,
            influencer_id: existingInfluencerId,
            status: assignment.status,
            fit_score: assignment.fitScore,
            fit_rationale: assignment.fitRationale,
            internal_notes: assignment.internalNotes,
          })
          .select("id")
          .single<{ id: string }>();

        if (relInsertError) {
          if (relInsertError.code === "23505") {
            existingMaps.brandInfluencerIds.add(existingInfluencerId);
            recordDuplicate(
              row,
              "Creator is already linked to this brand.",
              false
            );
            continue;
          }
          recordError(row, relInsertError.message);
          continue;
        }

        const outreachRes = await upsertImportedOutreachRecord(
          supabase,
          session.organizationId,
          session.user.id,
          targetBrandId,
          existingInfluencerId,
          insertedRel.id,
          row.detectedOutreachStatus,
          row.outreachDetectionState
        );

        if (!outreachRes.ok) {
          // Compensating cleanup of newly created brand_influencers row
          const { error: cleanupError } = await supabase
            .from("brand_influencers")
            .delete()
            .eq("organization_id", session.organizationId)
            .eq("id", insertedRel.id);

          const cleanupNotice = cleanupError
            ? ` (compensating cleanup of brand_influencers ${insertedRel.id} failed: ${cleanupError.message})`
            : "";
          recordError(
            row,
            `Failed to create baseline outreach record: ${outreachRes.error}${cleanupNotice}`
          );
          continue;
        }

        existingMaps.brandInfluencerIds.add(existingInfluencerId);
        existingMaps.outreachStatusByInfluencerId.set(
          existingInfluencerId,
          outreachRes.finalStatus
        );
        recordOutreachOutcome(row, outreachRes.action, outreachRes.finalStatus);
        linkedExistingCount++;
        continue;
      }

      // Case B: Brand-new influencer -> create influencer, brand_influencers, and baseline outreach_records
      const { data: createdInf, error: infInsertError } = await supabase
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

      if (infInsertError) {
        if (infInsertError.code === "23505") {
          recordDuplicate(
            row,
            "Creator handle already exists in organization (concurrent import).",
            false
          );
          continue;
        }
        recordError(row, infInsertError.message);
        continue;
      }

      const { data: createdRel, error: relInsertError } = await supabase
        .from("brand_influencers")
        .insert({
          organization_id: session.organizationId,
          brand_id: targetBrandId,
          influencer_id: createdInf.id,
          status: assignment.status,
          fit_score: assignment.fitScore,
          fit_rationale: assignment.fitRationale,
          internal_notes: assignment.internalNotes,
        })
        .select("id")
        .single<{ id: string }>();

      if (relInsertError || !createdRel) {
        const { error: cleanupError } = await supabase
          .from("influencers")
          .delete()
          .eq("organization_id", session.organizationId)
          .eq("id", createdInf.id);

        const cleanupNotice = cleanupError
          ? ` (compensating cleanup of influencer ${createdInf.id} failed: ${cleanupError.message})`
          : "";
        recordError(
          row,
          `Failed to link brand workspace: ${relInsertError?.message || "Unknown error"}${cleanupNotice}`
        );
        continue;
      }

      const outreachRes = await upsertImportedOutreachRecord(
        supabase,
        session.organizationId,
        session.user.id,
        targetBrandId,
        createdInf.id,
        createdRel.id,
        row.detectedOutreachStatus,
        row.outreachDetectionState
      );

      if (!outreachRes.ok) {
        const { error: cleanupError } = await supabase
          .from("influencers")
          .delete()
          .eq("organization_id", session.organizationId)
          .eq("id", createdInf.id);

        const cleanupNotice = cleanupError
          ? ` (compensating cleanup of influencer ${createdInf.id} failed: ${cleanupError.message})`
          : "";
        recordError(
          row,
          `Failed to create baseline outreach record: ${outreachRes.error}${cleanupNotice}`
        );
        continue;
      }

      existingMaps.influencersByHandle.set(
        payload.normalizedHandle,
        createdInf.id
      );
      existingMaps.brandInfluencerIds.add(createdInf.id);
      existingMaps.outreachStatusByInfluencerId.set(
        createdInf.id,
        outreachRes.finalStatus
      );
      recordOutreachOutcome(row, outreachRes.action, outreachRes.finalStatus);
      createdNewCount++;
    }

    const importedRows = createdNewCount + linkedExistingCount;
    const duplicateRows = duplicateInFileCount + duplicateExistingBrandCount;

    const errorLogPayload: ImportJobErrorLog = {
      errors: errors.slice(0, 200),
      duplicates: duplicates.slice(0, 200),
      manualReviewItems: manualReviewItems.slice(0, 200),
      summary: {
        createdNewCount,
        linkedExistingCount,
        duplicateInFileCount,
        duplicateExistingBrandCount,
        outreachStatusesImportedCount,
        existingStatusesUpdatedCount,
        manualReviewCount,
        noStatusInfoCount,
        outreachStatusCounts,
      },
    };

    const { error: jobUpdateError } = await supabase
      .from("import_jobs")
      .update({
        imported_rows: importedRows,
        duplicate_rows: duplicateRows,
        error_rows: errorRows,
        status: "completed",
        error_log: errorLogPayload,
      })
      .eq("id", importJobId)
      .eq("organization_id", session.organizationId);

    if (jobUpdateError) {
      return {
        success: false,
        error: `Import processed (${importedRows} imported), but updating import_jobs failed: ${jobUpdateError.message}`,
      };
    }

    revalidatePath("/influencers");
    revalidatePath("/outreach");
    revalidatePath("/");
    revalidatePath("/showcase");

    return {
      success: true,
      report: {
        jobId: importJobId,
        brandName: brand.name,
        fileName: safeFileName,
        status: "completed",
        totalRows: evaluatedRows.length,
        createdNewCount,
        linkedExistingCount,
        importedRows,
        duplicateInFileCount,
        duplicateExistingBrandCount,
        duplicateRows,
        errorRows,
        outreachStatusesImportedCount,
        existingStatusesUpdatedCount,
        manualReviewCount,
        noStatusInfoCount,
        outreachStatusCounts,
        errors,
        duplicates,
        manualReviewItems,
      },
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Excel import failed unexpectedly.";

    if (importJobId) {
      await supabase
        .from("import_jobs")
        .update({
          status: "failed",
          error_log: {
            errors: [
              {
                rowNumber: 0,
                name: "Job Error",
                handle: "—",
                reason: message,
              },
            ],
          },
        })
        .eq("id", importJobId)
        .eq("organization_id", session.organizationId);
    }

    return { success: false, error: message };
  }
}
