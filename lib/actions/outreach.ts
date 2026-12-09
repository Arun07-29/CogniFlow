"use server";

import { revalidatePath } from "next/cache";
import { verifyAdminSession } from "@/lib/auth";
import { isValidUuid } from "@/lib/influencer-validation";
import {
  isCanonicalOutreachStatus,
  isOutreachMessageType,
  validateDeleteOutreachInput,
  validateFollowUpDate,
  validateMessageBody,
  validateMessageLifecycleAction,
  validateOutreachNotes,
  type DeleteOutreachRecordsInput,
} from "@/lib/outreach-validation";
import { sanitizeDatabaseError } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import type {
  CanonicalOutreachStatus,
  MessageState,
  OutreachAuditLogEntry,
  OutreachMessageRecord,
  OutreachMessageType,
} from "@/types";

interface MessageRow {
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
}

interface AuditLogRow {
  id: string;
  actor_id: string | null;
  action: string;
  old_values: { status?: string } | null;
  new_values: { status?: string } | null;
  created_at: string;
}

function mapMessageRow(row: MessageRow): OutreachMessageRecord {
  return {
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
  };
}

export interface FetchOutreachThreadResult {
  success: boolean;
  messages: OutreachMessageRecord[];
  auditLogs: OutreachAuditLogEntry[];
  error?: string;
}

export interface OutreachActionResult {
  success: boolean;
  message?: OutreachMessageRecord;
  error?: string;
}

/**
 * Loads full message history (outreach_messages) and automated status audit
 * trail (audit_logs) for a specific outreach record scoped to the admin's org.
 */
export async function fetchOutreachThreadAction(
  outreachRecordId: string
): Promise<FetchOutreachThreadResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      messages: [],
      auditLogs: [],
      error: session.error || "Administrator authentication required.",
    };
  }

  if (!isValidUuid(outreachRecordId)) {
    return {
      success: false,
      messages: [],
      auditLogs: [],
      error: "Invalid outreach record identifier.",
    };
  }

  try {
    const supabase = await createClient();

    const { data: record, error: recordError } = await supabase
      .from("outreach_records")
      .select("id")
      .eq("id", outreachRecordId)
      .eq("organization_id", session.organizationId)
      .maybeSingle<{ id: string }>();

    if (recordError) {
      return {
        success: false,
        messages: [],
        auditLogs: [],
        error: recordError.message,
      };
    }

    if (!record) {
      return {
        success: false,
        messages: [],
        auditLogs: [],
        error: "Outreach record not found in your organization.",
      };
    }

    const [messagesRes, auditRes] = await Promise.all([
      supabase
        .from("outreach_messages")
        .select(
          "id, organization_id, outreach_record_id, ai_generation_id, message_type, sequence_number, body, status, approved_at, approved_by, sent_at, sent_by, sent_copy, created_at, updated_at"
        )
        .eq("organization_id", session.organizationId)
        .eq("outreach_record_id", outreachRecordId)
        .order("sequence_number", { ascending: true })
        .returns<MessageRow[]>(),
      supabase
        .from("audit_logs")
        .select("id, actor_id, action, old_values, new_values, created_at")
        .eq("organization_id", session.organizationId)
        .eq("entity_type", "outreach_records")
        .eq("entity_id", outreachRecordId)
        .order("created_at", { ascending: false })
        .limit(30)
        .returns<AuditLogRow[]>(),
    ]);

    if (messagesRes.error) {
      return {
        success: false,
        messages: [],
        auditLogs: [],
        error: messagesRes.error.message,
      };
    }

    if (auditRes.error) {
      return {
        success: false,
        messages: [],
        auditLogs: [],
        error: auditRes.error.message,
      };
    }

    const messages = (messagesRes.data ?? []).map(mapMessageRow);
    const auditLogs: OutreachAuditLogEntry[] = (auditRes.data ?? []).map(
      (entry) => ({
        id: entry.id,
        actorId: entry.actor_id,
        action: entry.action,
        oldStatus: isCanonicalOutreachStatus(entry.old_values?.status)
          ? entry.old_values.status
          : null,
        newStatus: isCanonicalOutreachStatus(entry.new_values?.status)
          ? entry.new_values.status
          : null,
        createdAt: entry.created_at,
      })
    );

    return {
      success: true,
      messages,
      auditLogs,
    };
  } catch (err) {
    return {
      success: false,
      messages: [],
      auditLogs: [],
      error:
        err instanceof Error
          ? err.message
          : "Failed to load outreach message history.",
    };
  }
}

export interface UpdateOutreachRecordInput {
  status: CanonicalOutreachStatus;
  nextFollowUpDate?: string | null;
  notes?: string | null;
  campaignId?: string | null;
}

/**
 * Updates an outreach record's manual pipeline status, follow-up date, notes,
 * or optional same-brand campaign assignment. Database triggers authoritatively
 * assign status_updated_at, status_updated_by, and audit_logs entries.
 */
export async function updateOutreachRecordAction(
  outreachRecordId: string,
  input: UpdateOutreachRecordInput
): Promise<OutreachActionResult> {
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

  if (!isValidUuid(outreachRecordId)) {
    return { success: false, error: "Invalid outreach record identifier." };
  }

  if (!isCanonicalOutreachStatus(input.status)) {
    return {
      success: false,
      error: "Invalid outreach status. Choose one of the 9 canonical statuses.",
    };
  }

  const dateRes = validateFollowUpDate(input.nextFollowUpDate);
  if (!dateRes.ok) {
    return { success: false, error: dateRes.error };
  }

  const notesRes = validateOutreachNotes(input.notes);
  if (!notesRes.ok) {
    return { success: false, error: notesRes.error };
  }

  const rawCampaignId = input.campaignId?.trim() || null;
  if (rawCampaignId && !isValidUuid(rawCampaignId)) {
    return { success: false, error: "Invalid campaign identifier." };
  }

  try {
    const supabase = await createClient();

    const { data: existing, error: lookupError } = await supabase
      .from("outreach_records")
      .select("id, brand_id, status, next_follow_up_date, notes, campaign_id")
      .eq("id", outreachRecordId)
      .eq("organization_id", session.organizationId)
      .maybeSingle<{
        id: string;
        brand_id: string;
        status: CanonicalOutreachStatus;
        next_follow_up_date: string | null;
        notes: string | null;
        campaign_id: string | null;
      }>();

    if (lookupError) {
      return { success: false, error: lookupError.message };
    }
    if (!existing) {
      return {
        success: false,
        error: "Outreach record not found in your organization.",
      };
    }

    if (rawCampaignId) {
      const { data: campaign, error: campError } = await supabase
        .from("campaigns")
        .select("id, brand_id")
        .eq("id", rawCampaignId)
        .eq("organization_id", session.organizationId)
        .maybeSingle<{ id: string; brand_id: string }>();

      if (campError) {
        return { success: false, error: campError.message };
      }
      if (!campaign || campaign.brand_id !== existing.brand_id) {
        return {
          success: false,
          error:
            "Selected campaign must belong to the same brand workspace as this outreach record.",
        };
      }
    }

    const updatePayload: {
      status: CanonicalOutreachStatus;
      next_follow_up_date?: string | null;
      notes?: string | null;
      campaign_id?: string | null;
    } = {
      status: input.status,
    };

    if (input.nextFollowUpDate !== undefined) {
      updatePayload.next_follow_up_date = dateRes.data;
    }
    if (input.notes !== undefined) {
      updatePayload.notes = notesRes.data;
    }
    if (input.campaignId !== undefined) {
      updatePayload.campaign_id = rawCampaignId;
    }

    // Do NOT pass status_updated_at or status_updated_by:
    // enforce_outreach_status_actor_trigger assigns them authoritatively on status change
    // and preserves them when status is unchanged.
    const { error: updateError } = await supabase
      .from("outreach_records")
      .update(updatePayload)
      .eq("id", outreachRecordId)
      .eq("organization_id", session.organizationId);

    if (updateError) {
      return { success: false, error: updateError.message };
    }

    revalidatePath("/outreach");
    revalidatePath("/influencers");
    revalidatePath("/showcase");

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update outreach record.",
    };
  }
}

export interface CreateOutreachDraftInput {
  messageType: OutreachMessageType;
  body: string;
  aiGenerationId?: string | null;
  markDraftReadyIfNotContacted?: boolean;
}

/**
 * Creates a new outreach draft (initial_outreach or follow_up) in status='draft'
 * with the next sequential sequence_number. Never pre-populates approved/sent fields.
 */
export async function createOutreachDraftAction(
  outreachRecordId: string,
  input: CreateOutreachDraftInput
): Promise<OutreachActionResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  if (!isValidUuid(outreachRecordId)) {
    return { success: false, error: "Invalid outreach record identifier." };
  }

  if (!isOutreachMessageType(input.messageType)) {
    return {
      success: false,
      error: "Message type must be initial_outreach or follow_up.",
    };
  }

  const rawGenerationId = input.aiGenerationId?.trim() || null;
  if (rawGenerationId && !isValidUuid(rawGenerationId)) {
    return { success: false, error: "Invalid AI generation identifier." };
  }

  const bodyRes = validateMessageBody(input.body);
  if (!bodyRes.ok) {
    return { success: false, error: bodyRes.error };
  }

  try {
    const supabase = await createClient();

    const { data: record, error: recordError } = await supabase
      .from("outreach_records")
      .select("id, status")
      .eq("id", outreachRecordId)
      .eq("organization_id", session.organizationId)
      .maybeSingle<{ id: string; status: CanonicalOutreachStatus }>();

    if (recordError) {
      return { success: false, error: recordError.message };
    }
    if (!record) {
      return {
        success: false,
        error: "Outreach record not found in your organization.",
      };
    }

    if (rawGenerationId) {
      const { data: genRow, error: genError } = await supabase
        .from("ai_generations")
        .select("id")
        .eq("id", rawGenerationId)
        .eq("organization_id", session.organizationId)
        .eq("outreach_record_id", outreachRecordId)
        .maybeSingle<{ id: string }>();

      if (genError) {
        return { success: false, error: genError.message };
      }
      if (!genRow) {
        return {
          success: false,
          error:
            "Referenced AI generation does not belong to this outreach record.",
        };
      }
    }

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const { data: latestRow, error: seqError } = await supabase
        .from("outreach_messages")
        .select("sequence_number")
        .eq("organization_id", session.organizationId)
        .eq("outreach_record_id", outreachRecordId)
        .order("sequence_number", { ascending: false })
        .limit(1)
        .maybeSingle<{ sequence_number: number }>();

      if (seqError) {
        return { success: false, error: seqError.message };
      }

      const nextSequence = (latestRow?.sequence_number ?? 0) + 1;

      const { data: inserted, error: insertError } = await supabase
        .from("outreach_messages")
        .insert({
          organization_id: session.organizationId,
          outreach_record_id: outreachRecordId,
          ai_generation_id: rawGenerationId,
          message_type: input.messageType,
          sequence_number: nextSequence,
          body: bodyRes.data,
          status: "draft",
        })
        .select(
          "id, organization_id, outreach_record_id, ai_generation_id, message_type, sequence_number, body, status, approved_at, approved_by, sent_at, sent_by, sent_copy, created_at, updated_at"
        )
        .single<MessageRow>();

      if (!insertError && inserted) {
        if (
          input.markDraftReadyIfNotContacted &&
          record.status === "not_contacted"
        ) {
          await supabase
            .from("outreach_records")
            .update({ status: "draft_ready" })
            .eq("id", outreachRecordId)
            .eq("organization_id", session.organizationId)
            .eq("status", "not_contacted");
        }

        revalidatePath("/outreach");
        revalidatePath("/ai-studio");
        revalidatePath("/showcase");
        return { success: true, message: mapMessageRow(inserted) };
      }

      if (insertError?.code === "23505" && attempt === 0) {
        continue;
      }

      return {
        success: false,
        error: insertError?.message || "Failed to create outreach draft.",
      };
    }

    return {
      success: false,
      error: "Concurrent draft sequence conflict. Please try again.",
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to create outreach draft.",
    };
  }
}

/**
 * Edits the body of an existing draft message. Rejects edits on approved or sent messages.
 */
export async function updateOutreachDraftAction(
  messageId: string,
  body: string
): Promise<OutreachActionResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  if (!isValidUuid(messageId)) {
    return { success: false, error: "Invalid message identifier." };
  }

  const bodyRes = validateMessageBody(body);
  if (!bodyRes.ok) {
    return { success: false, error: bodyRes.error };
  }

  try {
    const supabase = await createClient();

    const { data: existing, error: lookupError } = await supabase
      .from("outreach_messages")
      .select("id, status")
      .eq("id", messageId)
      .eq("organization_id", session.organizationId)
      .maybeSingle<{ id: string; status: MessageState }>();

    if (lookupError) {
      return { success: false, error: lookupError.message };
    }
    if (!existing) {
      return {
        success: false,
        error: "Message not found in your organization.",
      };
    }

    const guard = validateMessageLifecycleAction(existing.status, "edit_draft");
    if (!guard.ok) {
      return { success: false, error: guard.error };
    }

    const { data: updated, error: updateError } = await supabase
      .from("outreach_messages")
      .update({ body: bodyRes.data })
      .eq("id", messageId)
      .eq("organization_id", session.organizationId)
      .eq("status", "draft")
      .select(
        "id, organization_id, outreach_record_id, ai_generation_id, message_type, sequence_number, body, status, approved_at, approved_by, sent_at, sent_by, sent_copy, created_at, updated_at"
      )
      .maybeSingle<MessageRow>();

    if (updateError) {
      return { success: false, error: updateError.message };
    }
    if (!updated) {
      return {
        success: false,
        error: "Draft message could not be updated because its state changed.",
      };
    }

    revalidatePath("/outreach");
    return { success: true, message: mapMessageRow(updated) };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update draft.",
    };
  }
}

/**
 * Transitions a draft message -> approved. Database triggers authoritatively
 * populate approved_by = auth.uid() and approved_at = clock_timestamp().
 * Does NOT mark any message or outreach record as sent.
 */
export async function approveOutreachMessageAction(
  messageId: string,
  editedBody?: string
): Promise<OutreachActionResult> {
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

  if (!isValidUuid(messageId)) {
    return { success: false, error: "Invalid message identifier." };
  }

  let bodyOverride: string | undefined;
  if (editedBody !== undefined) {
    const bodyRes = validateMessageBody(editedBody);
    if (!bodyRes.ok) {
      return { success: false, error: bodyRes.error };
    }
    bodyOverride = bodyRes.data;
  }

  try {
    const supabase = await createClient();

    const { data: existing, error: lookupError } = await supabase
      .from("outreach_messages")
      .select("id, body, status")
      .eq("id", messageId)
      .eq("organization_id", session.organizationId)
      .maybeSingle<{ id: string; body: string; status: MessageState }>();

    if (lookupError) {
      return { success: false, error: lookupError.message };
    }
    if (!existing) {
      return {
        success: false,
        error: "Message not found in your organization.",
      };
    }

    const guard = validateMessageLifecycleAction(existing.status, "approve");
    if (!guard.ok) {
      return { success: false, error: guard.error };
    }

    const finalBodyCheck = validateMessageBody(bodyOverride ?? existing.body);
    if (!finalBodyCheck.ok) {
      return { success: false, error: finalBodyCheck.error };
    }

    // Do NOT supply approved_at or approved_by:
    // validate_outreach_message_lifecycle_trigger assigns them authoritatively.
    const updatePayload: { status: "approved"; body?: string } = {
      status: "approved",
    };
    if (bodyOverride !== undefined) {
      updatePayload.body = bodyOverride;
    }

    const { data: updated, error: updateError } = await supabase
      .from("outreach_messages")
      .update(updatePayload)
      .eq("id", messageId)
      .eq("organization_id", session.organizationId)
      .eq("status", "draft")
      .select(
        "id, organization_id, outreach_record_id, ai_generation_id, message_type, sequence_number, body, status, approved_at, approved_by, sent_at, sent_by, sent_copy, created_at, updated_at"
      )
      .maybeSingle<MessageRow>();

    if (updateError) {
      return { success: false, error: updateError.message };
    }
    if (!updated) {
      return {
        success: false,
        error: "Draft message could not be approved because its state changed.",
      };
    }

    revalidatePath("/outreach");
    return { success: true, message: mapMessageRow(updated) };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to approve draft message.",
    };
  }
}

export interface RecordManuallySentInput {
  sentCopy: string;
  alsoMarkRecordSent?: boolean;
}

/**
 * Transitions an approved message -> sent with an explicit snapshot (sent_copy)
 * after the administrator manually sends the DM on Instagram.
 * Database triggers lock approved body/metadata and assign sent_by and sent_at.
 */
export async function recordManuallySentMessageAction(
  messageId: string,
  input: RecordManuallySentInput
): Promise<OutreachActionResult> {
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

  if (!isValidUuid(messageId)) {
    return { success: false, error: "Invalid message identifier." };
  }

  const copyRes = validateMessageBody(input.sentCopy, "Sent message copy");
  if (!copyRes.ok) {
    return { success: false, error: copyRes.error };
  }

  try {
    const supabase = await createClient();

    const { data: existing, error: lookupError } = await supabase
      .from("outreach_messages")
      .select("id, outreach_record_id, status")
      .eq("id", messageId)
      .eq("organization_id", session.organizationId)
      .maybeSingle<{
        id: string;
        outreach_record_id: string;
        status: MessageState;
      }>();

    if (lookupError) {
      return { success: false, error: lookupError.message };
    }
    if (!existing) {
      return {
        success: false,
        error: "Message not found in your organization.",
      };
    }

    const guard = validateMessageLifecycleAction(existing.status, "mark_sent");
    if (!guard.ok) {
      return { success: false, error: guard.error };
    }

    // Never pass body, approved_at, approved_by, sent_at, or sent_by:
    // Case D of validate_outreach_message_lifecycle_trigger enforces immutability
    // and assigns sent_by = auth.uid() and sent_at = clock_timestamp().
    const { data: updated, error: updateError } = await supabase
      .from("outreach_messages")
      .update({
        status: "sent",
        sent_copy: copyRes.data,
      })
      .eq("id", messageId)
      .eq("organization_id", session.organizationId)
      .eq("status", "approved")
      .select(
        "id, organization_id, outreach_record_id, ai_generation_id, message_type, sequence_number, body, status, approved_at, approved_by, sent_at, sent_by, sent_copy, created_at, updated_at"
      )
      .maybeSingle<MessageRow>();

    if (updateError) {
      return { success: false, error: updateError.message };
    }
    if (!updated) {
      return {
        success: false,
        error:
          "Approved message could not be recorded as sent because its state changed.",
      };
    }

    if (input.alsoMarkRecordSent) {
      const { error: recordUpdateError } = await supabase
        .from("outreach_records")
        .update({ status: "sent" })
        .eq("id", existing.outreach_record_id)
        .eq("organization_id", session.organizationId);

      if (recordUpdateError) {
        return {
          success: false,
          message: mapMessageRow(updated),
          error: `Message was recorded as sent, but updating the outreach pipeline status failed: ${recordUpdateError.message}`,
        };
      }
    }

    revalidatePath("/outreach");
    revalidatePath("/influencers");
    revalidatePath("/showcase");

    return { success: true, message: mapMessageRow(updated) };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to record manually sent message.",
    };
  }
}

/**
 * Deletes an unapproved draft message. Approved and sent messages cannot be deleted.
 */
export async function deleteOutreachDraftAction(
  messageId: string
): Promise<OutreachActionResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  if (!isValidUuid(messageId)) {
    return { success: false, error: "Invalid message identifier." };
  }

  try {
    const supabase = await createClient();

    const { data: existing, error: lookupError } = await supabase
      .from("outreach_messages")
      .select("id, status")
      .eq("id", messageId)
      .eq("organization_id", session.organizationId)
      .maybeSingle<{ id: string; status: MessageState }>();

    if (lookupError) {
      return { success: false, error: lookupError.message };
    }
    if (!existing) {
      return {
        success: false,
        error: "Message not found in your organization.",
      };
    }

    const guard = validateMessageLifecycleAction(existing.status, "delete_draft");
    if (!guard.ok) {
      return { success: false, error: guard.error };
    }

    const { error: deleteError } = await supabase
      .from("outreach_messages")
      .delete()
      .eq("id", messageId)
      .eq("organization_id", session.organizationId)
      .eq("status", "draft");

    if (deleteError) {
      return { success: false, error: deleteError.message };
    }

    revalidatePath("/outreach");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to delete draft message.",
    };
  }
}

export interface DeleteOutreachRecordsResult {
  success: boolean;
  deletedCount?: number;
  error?: string;
}

/**
 * Deletes specific outreach records, all outreach records in a brand workspace,
 * or all outreach records across the organization. Uses admin_delete_outreach_records
 * when deployed, and safely falls back to RLS-scoped direct delete otherwise.
 */
export async function deleteOutreachRecordsAction(
  input: DeleteOutreachRecordsInput
): Promise<DeleteOutreachRecordsResult> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
    return {
      success: false,
      error: session.error || "Administrator authentication required.",
    };
  }

  const validation = validateDeleteOutreachInput(input);
  if (!validation.ok) {
    return { success: false, error: validation.error };
  }

  const { scope, brandId, recordIds } = validation.data;

  try {
    const supabase = await createClient();

    if (scope === "brand" && brandId) {
      const { data: brandRow, error: brandError } = await supabase
        .from("brands")
        .select("id")
        .eq("id", brandId)
        .eq("organization_id", session.organizationId)
        .maybeSingle<{ id: string }>();

      if (brandError) {
        return {
          success: false,
          error: sanitizeDatabaseError(brandError, "Unable to verify brand workspace."),
        };
      }
      if (!brandRow) {
        return {
          success: false,
          error: "Brand workspace not found in your organization.",
        };
      }
    }

    const { data: rpcData, error: rpcError } = await supabase.rpc(
      "admin_delete_outreach_records",
      {
        p_scope: scope,
        p_brand_id: scope === "brand" ? brandId : null,
        p_record_ids: scope === "selected" ? recordIds : null,
      }
    );

    if (!rpcError) {
      const parsedCount =
        rpcData &&
        typeof rpcData === "object" &&
        "deleted_count" in rpcData &&
        typeof (rpcData as { deleted_count?: unknown }).deleted_count === "number"
          ? (rpcData as { deleted_count: number }).deleted_count
          : 0;

      revalidatePath("/outreach");
      revalidatePath("/dashboard");
      revalidatePath("/influencers");
      revalidatePath("/ai-studio");
      revalidatePath("/showcase");

      return { success: true, deletedCount: parsedCount };
    }

    const errCode = (rpcError as { code?: string }).code ?? "";
    const errMsg = rpcError.message ?? "";
    const isRpcMissing =
      errCode === "PGRST202" ||
      errCode === "42883" ||
      errMsg.toLowerCase().includes("could not find the function") ||
      errMsg.toLowerCase().includes("does not exist");

    if (!isRpcMissing) {
      return {
        success: false,
        error: sanitizeDatabaseError(rpcError, "Failed to delete outreach records."),
      };
    }

    // Fallback when migration SQL has not yet added admin_delete_outreach_records
    let deletedCount = 0;

    if (scope === "selected") {
      const { data: deletedRows, error: delError } = await supabase
        .from("outreach_records")
        .delete()
        .eq("organization_id", session.organizationId)
        .in("id", recordIds)
        .select("id");

      if (delError) {
        if (delError.message?.toLowerCase().includes("permanent and cannot be deleted")) {
          return {
            success: false,
            error:
              "One or more selected records contain historical sent messages. Run the latest SQL migration (20261209000000_rundown_brands_and_showcase_daily_progress.sql) in Supabase SQL Editor to enable full record clearing.",
          };
        }
        return {
          success: false,
          error: sanitizeDatabaseError(delError, "Failed to delete outreach record."),
        };
      }
      deletedCount = deletedRows?.length ?? 0;
    } else {
      let query = supabase
        .from("outreach_records")
        .delete()
        .eq("organization_id", session.organizationId);

      if (scope === "brand" && brandId) {
        query = query.eq("brand_id", brandId);
      }

      const { data: deletedRows, error: delError } = await query.select("id");

      if (delError) {
        if (delError.message?.toLowerCase().includes("permanent and cannot be deleted")) {
          return {
            success: false,
            error:
              "Some records have sent Instagram message history protected by the database trigger. Apply 20261209000000_rundown_brands_and_showcase_daily_progress.sql (or reset_operational_data.sql) in Supabase SQL Editor first to clear all records.",
          };
        }
        return {
          success: false,
          error: sanitizeDatabaseError(delError, "Failed to clear outreach records."),
        };
      }
      deletedCount = deletedRows?.length ?? 0;
    }

    revalidatePath("/outreach");
    revalidatePath("/dashboard");
    revalidatePath("/influencers");
    revalidatePath("/ai-studio");
    revalidatePath("/showcase");

    return { success: true, deletedCount };
  } catch (err) {
    return {
      success: false,
      error: sanitizeDatabaseError(err, "Failed to delete outreach records."),
    };
  }
}
