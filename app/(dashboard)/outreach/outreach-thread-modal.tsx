"use client";

import * as React from "react";
import {
  X,
  Loader2,
  AlertCircle,
  Check,
  Camera,
  ExternalLink,
  Copy,
  Lock,
  Send,
  ShieldCheck,
  Trash2,
  Plus,
  History,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import {
  approveOutreachMessageAction,
  createOutreachDraftAction,
  deleteOutreachDraftAction,
  fetchOutreachThreadAction,
  recordManuallySentMessageAction,
  updateOutreachDraftAction,
  updateOutreachRecordAction,
} from "@/lib/actions/outreach";
import {
  CANONICAL_OUTREACH_STATUSES,
  OUTREACH_STATUS_LABELS,
} from "@/lib/outreach-validation";
import {
  MessageStateBadge,
  OutreachStatusBadge,
} from "./outreach-status-badge";
import type {
  CanonicalOutreachStatus,
  OutreachAuditLogEntry,
  OutreachCampaignSummary,
  OutreachMessageRecord,
  OutreachMessageType,
  OutreachPipelineRecord,
} from "@/types";

interface OutreachThreadModalProps {
  record: OutreachPipelineRecord;
  brandCampaigns: OutreachCampaignSummary[];
  onClose: () => void;
  onUpdated: () => void;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function OutreachThreadModal({
  record,
  brandCampaigns,
  onClose,
  onUpdated,
}: OutreachThreadModalProps) {
  const [status, setStatus] = React.useState<CanonicalOutreachStatus>(
    record.status
  );
  const [nextFollowUpDate, setNextFollowUpDate] = React.useState(
    record.nextFollowUpDate ?? ""
  );
  const [campaignId, setCampaignId] = React.useState(record.campaignId ?? "");
  const [notes, setNotes] = React.useState(record.notes ?? "");

  const [messages, setMessages] = React.useState<OutreachMessageRecord[]>([]);
  const [auditLogs, setAuditLogs] = React.useState<OutreachAuditLogEntry[]>([]);
  const [isLoadingThread, setIsLoadingThread] = React.useState(true);

  const [draftEdits, setDraftEdits] = React.useState<Record<string, string>>(
    {}
  );
  const [sendCopyEdits, setSendCopyEdits] = React.useState<
    Record<string, string>
  >({});
  const [openSendFormId, setOpenSendFormId] = React.useState<string | null>(
    null
  );
  const [alsoMarkSentByMsg, setAlsoMarkSentByMsg] = React.useState<
    Record<string, boolean>
  >({});
  const [copiedMessageId, setCopiedMessageId] = React.useState<string | null>(
    null
  );

  const [composerType, setComposerType] =
    React.useState<OutreachMessageType>("initial_outreach");
  const [composerBody, setComposerBody] = React.useState("");

  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const applyThreadPayload = React.useCallback(
    (loadedMessages: OutreachMessageRecord[], loadedAudit: OutreachAuditLogEntry[]) => {
      setMessages(loadedMessages);
      setAuditLogs(loadedAudit);
      setDraftEdits(() => {
        const next: Record<string, string> = {};
        for (const msg of loadedMessages) {
          if (msg.status === "draft") {
            next[msg.id] = msg.body;
          }
        }
        return next;
      });
      setSendCopyEdits(() => {
        const next: Record<string, string> = {};
        for (const msg of loadedMessages) {
          if (msg.status === "approved") {
            next[msg.id] = msg.body;
          }
        }
        return next;
      });
      setComposerType(
        loadedMessages.length === 0 ? "initial_outreach" : "follow_up"
      );
    },
    []
  );

  const reloadThread = React.useCallback(async () => {
    const res = await fetchOutreachThreadAction(record.id);
    if (!res.success) {
      setError(res.error || "Failed to load outreach history.");
      return;
    }
    applyThreadPayload(res.messages, res.auditLogs);
  }, [applyThreadPayload, record.id]);

  React.useEffect(() => {
    let cancelled = false;
    fetchOutreachThreadAction(record.id).then((res) => {
      if (cancelled) return;
      if (!res.success) {
        setError(res.error || "Failed to load outreach message history.");
      } else {
        applyThreadPayload(res.messages, res.auditLogs);
      }
      setIsLoadingThread(false);
    });
    return () => {
      cancelled = true;
    };
  }, [applyThreadPayload, record.id]);

  const handleSaveRecordDetails = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    startTransition(async () => {
      const res = await updateOutreachRecordAction(record.id, {
        status,
        nextFollowUpDate: nextFollowUpDate.trim() || null,
        notes,
        campaignId: campaignId || null,
      });

      if (!res.success) {
        setError(res.error || "Unable to update outreach record.");
        return;
      }

      setFeedback("Outreach status and details saved.");
      await reloadThread();
      onUpdated();
    });
  };

  const handleCreateDraft = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    startTransition(async () => {
      const res = await createOutreachDraftAction(record.id, {
        messageType: composerType,
        body: composerBody,
      });

      if (!res.success) {
        setError(res.error || "Unable to create draft message.");
        return;
      }

      setComposerBody("");
      setFeedback(
        `${
          composerType === "initial_outreach" ? "Initial outreach" : "Follow-up"
        } draft created.`
      );
      await reloadThread();
      onUpdated();
    });
  };

  const handleSaveDraft = (messageId: string) => {
    setError(null);
    setFeedback(null);
    const body = draftEdits[messageId] ?? "";

    startTransition(async () => {
      const res = await updateOutreachDraftAction(messageId, body);
      if (!res.success) {
        setError(res.error || "Unable to save draft.");
        return;
      }
      setFeedback("Draft updated.");
      await reloadThread();
      onUpdated();
    });
  };

  const handleApproveDraft = (messageId: string) => {
    setError(null);
    setFeedback(null);
    const body = draftEdits[messageId];

    startTransition(async () => {
      const res = await approveOutreachMessageAction(messageId, body);
      if (!res.success) {
        setError(res.error || "Unable to approve draft.");
        return;
      }
      setFeedback(
        "Draft approved and locked. Copy it to send manually via Instagram DM, then record it as sent."
      );
      await reloadThread();
      onUpdated();
    });
  };

  const handleDeleteDraft = (messageId: string) => {
    setError(null);
    setFeedback(null);

    startTransition(async () => {
      const res = await deleteOutreachDraftAction(messageId);
      if (!res.success) {
        setError(res.error || "Unable to delete draft.");
        return;
      }
      setFeedback("Draft deleted.");
      await reloadThread();
      onUpdated();
    });
  };

  const handleCopyText = async (messageId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMessageId(messageId);
      setTimeout(() => {
        setCopiedMessageId((prev) => (prev === messageId ? null : prev));
      }, 2500);
    } catch {
      setError(
        "Clipboard access was blocked by the browser. Please select and copy the text manually."
      );
    }
  };

  const handleOpenSendConfirmation = (msg: OutreachMessageRecord) => {
    setOpenSendFormId((prev) => (prev === msg.id ? null : msg.id));
    setSendCopyEdits((prev) => ({
      ...prev,
      [msg.id]: prev[msg.id] ?? msg.body,
    }));
    setAlsoMarkSentByMsg((prev) => ({
      ...prev,
      [msg.id]:
        prev[msg.id] ??
        (status === "not_contacted" ||
          status === "draft_ready" ||
          status === "follow_up_needed"),
    }));
  };

  const handleRecordSent = (messageId: string) => {
    setError(null);
    setFeedback(null);
    const sentCopy = sendCopyEdits[messageId] ?? "";
    const shouldMarkStatus = Boolean(alsoMarkSentByMsg[messageId]);

    startTransition(async () => {
      const res = await recordManuallySentMessageAction(messageId, {
        sentCopy,
        alsoMarkRecordSent: shouldMarkStatus,
      });

      if (!res.success) {
        setError(res.error || "Unable to record manually sent message.");
        return;
      }

      if (shouldMarkStatus) {
        setStatus("sent");
      }
      setOpenSendFormId(null);
      setFeedback(
        "Sent message snapshot recorded permanently in outreach_messages."
      );
      await reloadThread();
      onUpdated();
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="outreach-thread-title"
    >
      <Card className="w-full max-w-4xl max-h-[92vh] flex flex-col border-border bg-card shadow-xl">
        {/* Header */}
        <CardHeader className="p-5 pb-3 border-b border-border/60 flex flex-row items-start justify-between gap-4 shrink-0">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle
                id="outreach-thread-title"
                className="text-base font-semibold truncate"
              >
                {record.influencerName}
              </CardTitle>
              <Badge variant="outline" className="text-[10px]">
                {record.brandName}
              </Badge>
              <OutreachStatusBadge status={status} />
              {record.fitScore !== null && (
                <Badge variant="secondary" className="text-[10px] font-mono">
                  Fit {record.fitScore}/100
                </Badge>
              )}
            </div>
            <CardDescription className="text-xs text-muted-foreground flex flex-wrap items-center gap-3">
              <a
                href={record.influencerProfileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-foreground hover:text-primary transition-colors"
              >
                <Camera className="size-3 text-pink-500" />
                <span>{record.influencerHandle}</span>
                <ExternalLink className="size-3" />
              </a>
              <span>·</span>
              <span>Status updated {formatDateTime(record.statusUpdatedAt)}</span>
            </CardDescription>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close outreach thread"
          >
            <X className="size-4" />
          </Button>
        </CardHeader>

        {/* Scrollable Content */}
        <CardContent className="p-5 overflow-y-auto flex flex-col gap-6 text-xs flex-1">
          {/* Manual Workflow Notice */}
          <div className="flex items-start gap-2.5 rounded-lg border border-border/80 bg-muted/30 p-3 text-[11px] text-muted-foreground">
            <Info className="size-4 text-primary shrink-0 mt-0.5" />
            <span>
              <strong className="text-foreground">Manual Instagram Outreach:</strong>{" "}
              Approving a draft only locks it for manual copying — it does{" "}
              <em>not</em> send an Instagram DM. Copy an approved message, send it
              yourself on Instagram, then click <strong>Record Manually Sent</strong>.
            </span>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {feedback && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
              <Check className="size-4 shrink-0 mt-0.5" />
              <span>{feedback}</span>
            </div>
          )}

          {/* Section 1: Manual Status & Outreach Record Settings */}
          <form
            onSubmit={handleSaveRecordDetails}
            className="rounded-xl border border-border/80 bg-muted/15 p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                Outreach Pipeline Status & Tracking
              </h2>
              <span className="text-[11px] text-muted-foreground">
                Actor & timestamp logged automatically by database trigger
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="outreach-status-select"
                  className="text-[11px] font-medium text-foreground"
                >
                  Pipeline Status
                </label>
                <select
                  id="outreach-status-select"
                  value={status}
                  disabled={isPending}
                  onChange={(e) =>
                    setStatus(e.target.value as CanonicalOutreachStatus)
                  }
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                >
                  {CANONICAL_OUTREACH_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {OUTREACH_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="outreach-followup-date"
                  className="text-[11px] font-medium text-foreground"
                >
                  Next Follow-up Date
                </label>
                <input
                  id="outreach-followup-date"
                  type="date"
                  value={nextFollowUpDate}
                  disabled={isPending}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="outreach-campaign-select"
                  className="text-[11px] font-medium text-foreground"
                >
                  Optional Campaign ({record.brandName})
                </label>
                <select
                  id="outreach-campaign-select"
                  value={campaignId}
                  disabled={isPending}
                  onChange={(e) => setCampaignId(e.target.value)}
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                >
                  <option value="">No Campaign (Standalone Outreach)</option>
                  {brandCampaigns.map((camp) => (
                    <option key={camp.id} value={camp.id}>
                      {camp.name} ({camp.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="outreach-notes"
                className="text-[11px] font-medium text-foreground"
              >
                Internal Outreach Notes
              </label>
              <textarea
                id="outreach-notes"
                rows={2}
                value={notes}
                disabled={isPending}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Track Instagram DM observations, collaboration deliverables, rate quotes, or follow-up reminders..."
                className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground resize-y"
              />
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={isPending}
                className="h-8 text-xs gap-1.5"
              >
                {isPending && <Loader2 className="size-3.5 animate-spin" />}
                <span>Save Status & Details</span>
              </Button>
            </div>
          </form>

          {/* Section 2: Outreach Message History */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                Message History ({messages.length})
              </h2>
              <span className="text-[11px] text-muted-foreground font-mono">
                Lifecycle: draft → approved → sent (immutable)
              </span>
            </div>

            {isLoadingThread ? (
              <div className="rounded-xl border border-border/60 p-6 flex items-center justify-center gap-2 text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                <span>Loading message history from Supabase…</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground">
                No outreach messages yet for this brand-creator pair. Compose an
                initial outreach draft below.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {messages.map((msg) => {
                  const isDraft = msg.status === "draft";
                  const isApproved = msg.status === "approved";
                  const isSent = msg.status === "sent";
                  const isSendFormOpen = openSendFormId === msg.id;

                  return (
                    <div
                      key={msg.id}
                      className={`rounded-xl border p-4 flex flex-col gap-3 ${
                        isSent
                          ? "border-emerald-500/30 bg-emerald-500/5"
                          : isApproved
                          ? "border-sky-500/30 bg-sky-500/5"
                          : "border-border bg-card"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="secondary"
                            className="text-[10px] font-mono"
                          >
                            #{msg.sequenceNumber}
                          </Badge>
                          <span className="font-semibold text-foreground">
                            {msg.messageType === "initial_outreach"
                              ? "Initial Outreach"
                              : "Follow-up Message"}
                          </span>
                          <MessageStateBadge status={msg.status} />
                        </div>

                        <div className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-2">
                          {isDraft && (
                            <span>Updated {formatDateTime(msg.updatedAt)}</span>
                          )}
                          {msg.approvedAt && (
                            <span>
                              Approved {formatDateTime(msg.approvedAt)}
                            </span>
                          )}
                          {msg.sentAt && (
                            <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                              Sent {formatDateTime(msg.sentAt)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* DRAFT STATE */}
                      {isDraft && (
                        <>
                          <textarea
                            rows={4}
                            value={draftEdits[msg.id] ?? msg.body}
                            disabled={isPending}
                            onChange={(e) =>
                              setDraftEdits((prev) => ({
                                ...prev,
                                [msg.id]: e.target.value,
                              }))
                            }
                            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground leading-relaxed resize-y"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              disabled={isPending}
                              onClick={() => handleDeleteDraft(msg.id)}
                              className="text-xs text-muted-foreground hover:text-destructive gap-1"
                            >
                              <Trash2 className="size-3" />
                              <span>Delete Draft</span>
                            </Button>

                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                disabled={isPending}
                                onClick={() => handleSaveDraft(msg.id)}
                                className="text-xs"
                              >
                                Save Draft
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                disabled={isPending}
                                onClick={() => handleApproveDraft(msg.id)}
                                className="text-xs gap-1"
                              >
                                <ShieldCheck className="size-3" />
                                <span>Approve Draft</span>
                              </Button>
                            </div>
                          </div>
                        </>
                      )}

                      {/* APPROVED STATE (LOCKED BODY, READY TO COPY & RECORD MANUAL SEND) */}
                      {isApproved && (
                        <>
                          <div className="rounded-lg border border-border/80 bg-background p-3 text-xs text-foreground whitespace-pre-wrap leading-relaxed">
                            {msg.body}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                              <Lock className="size-3" />
                              <span>
                                Approved copy locked — not sent until recorded below
                              </span>
                            </span>

                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                disabled={isPending}
                                onClick={() => handleCopyText(msg.id, msg.body)}
                                className="text-xs gap-1"
                              >
                                {copiedMessageId === msg.id ? (
                                  <>
                                    <Check className="size-3 text-emerald-500" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="size-3" />
                                    <span>Copy to Clipboard</span>
                                  </>
                                )}
                              </Button>

                              <Button
                                type="button"
                                size="xs"
                                disabled={isPending}
                                onClick={() => handleOpenSendConfirmation(msg)}
                                className="text-xs gap-1"
                              >
                                <Send className="size-3" />
                                <span>
                                  {isSendFormOpen
                                    ? "Cancel"
                                    : "Record Manually Sent"}
                                </span>
                              </Button>
                            </div>
                          </div>

                          {isSendFormOpen && (
                            <div className="rounded-lg border border-border bg-muted/30 p-3 flex flex-col gap-2.5 mt-1">
                              <div className="font-semibold text-foreground">
                                Confirm Manual Instagram Send (Exact Sent Copy Snapshot)
                              </div>
                              <textarea
                                rows={3}
                                value={sendCopyEdits[msg.id] ?? msg.body}
                                disabled={isPending}
                                onChange={(e) =>
                                  setSendCopyEdits((prev) => ({
                                    ...prev,
                                    [msg.id]: e.target.value,
                                  }))
                                }
                                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground resize-y"
                              />
                              <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={Boolean(alsoMarkSentByMsg[msg.id])}
                                  disabled={isPending}
                                  onChange={(e) =>
                                    setAlsoMarkSentByMsg((prev) => ({
                                      ...prev,
                                      [msg.id]: e.target.checked,
                                    }))
                                  }
                                  className="rounded border-border"
                                />
                                <span>
                                  Also update outreach pipeline status to{" "}
                                  <code className="font-mono">sent</code>
                                </span>
                              </label>
                              <div className="flex justify-end">
                                <Button
                                  type="button"
                                  size="xs"
                                  disabled={isPending}
                                  onClick={() => handleRecordSent(msg.id)}
                                  className="text-xs gap-1"
                                >
                                  {isPending && (
                                    <Loader2 className="size-3 animate-spin" />
                                  )}
                                  <span>Confirm & Lock as Sent</span>
                                </Button>
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {/* SENT STATE (IMMUTABLE SNAPSHOT) */}
                      {isSent && (
                        <>
                          <div className="rounded-lg border border-emerald-500/25 bg-background p-3 text-xs text-foreground whitespace-pre-wrap leading-relaxed">
                            {msg.sentCopy ?? msg.body}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                              <Lock className="size-3" />
                              <span>
                                Permanent sent snapshot — immutable historical record
                              </span>
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() =>
                                handleCopyText(
                                  msg.id,
                                  msg.sentCopy ?? msg.body
                                )
                              }
                              className="text-[11px] gap-1"
                            >
                              {copiedMessageId === msg.id ? (
                                <>
                                  <Check className="size-3 text-emerald-500" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="size-3" />
                                  <span>Copy Sent Copy</span>
                                </>
                              )}
                            </Button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 3: Compose New Draft (Initial Outreach or Follow-up) */}
          <form
            onSubmit={handleCreateDraft}
            className="rounded-xl border border-border/80 bg-muted/15 p-4 flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                Compose New Draft
              </h3>

              <select
                value={composerType}
                disabled={isPending}
                onChange={(e) =>
                  setComposerType(e.target.value as OutreachMessageType)
                }
                aria-label="Message type"
                className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-foreground"
              >
                <option value="initial_outreach">Initial Outreach</option>
                <option value="follow_up">Follow-up Message</option>
              </select>
            </div>

            <textarea
              rows={3}
              required
              value={composerBody}
              disabled={isPending}
              onChange={(e) => setComposerBody(e.target.value)}
              placeholder={
                composerType === "initial_outreach"
                  ? `Write an initial Instagram DM draft for ${record.influencerName} (${record.brandName})...`
                  : `Write a follow-up Instagram DM draft for ${record.influencerName}...`
              }
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground resize-y"
            />

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground">
                New messages always start as an editable{" "}
                <code className="font-mono">draft</code>.
              </span>
              <Button
                type="submit"
                size="sm"
                disabled={isPending || !composerBody.trim()}
                className="h-8 text-xs gap-1.5"
              >
                {isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Plus className="size-3.5" />
                )}
                <span>Create Draft</span>
              </Button>
            </div>
          </form>

          {/* Section 4: Automated Database Audit Trail (Read-only) */}
          <details className="rounded-xl border border-border/70 bg-card p-3.5">
            <summary className="cursor-pointer font-semibold text-foreground flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <History className="size-3.5 text-muted-foreground" />
                <span>Status Audit Trail ({auditLogs.length})</span>
              </span>
              <span className="text-[11px] font-normal text-muted-foreground">
                Recorded automatically by audit_outreach_status_trigger
              </span>
            </summary>

            <div className="mt-3 pt-3 border-t border-border/60">
              {auditLogs.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  No status transitions logged yet for this record.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {auditLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-[11px] py-1 border-b border-border/40 last:border-b-0"
                    >
                      <div className="flex items-center gap-1.5">
                        {entry.oldStatus ? (
                          <OutreachStatusBadge status={entry.oldStatus} />
                        ) : (
                          <span className="font-mono text-muted-foreground">
                            —
                          </span>
                        )}
                        <span className="text-muted-foreground">→</span>
                        {entry.newStatus ? (
                          <OutreachStatusBadge status={entry.newStatus} />
                        ) : (
                          <span className="font-mono text-muted-foreground">
                            —
                          </span>
                        )}
                      </div>
                      <span className="text-muted-foreground font-mono">
                        {formatDateTime(entry.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </details>
        </CardContent>

        {/* Footer */}
        <div className="p-4 px-5 border-t border-border/60 bg-muted/20 flex justify-end shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isPending}
            className="text-xs h-8"
          >
            Done
          </Button>
        </div>
      </Card>
    </div>
  );
}
