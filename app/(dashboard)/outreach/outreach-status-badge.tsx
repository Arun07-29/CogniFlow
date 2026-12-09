"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { OUTREACH_STATUS_LABELS } from "@/lib/outreach-validation";
import type { CanonicalOutreachStatus, MessageState } from "@/types";

const STATUS_BADGE_CLASSES: Record<CanonicalOutreachStatus, string> = {
  not_contacted:
    "border-border bg-muted/60 text-muted-foreground",
  draft_ready:
    "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  sent:
    "border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  seen:
    "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  replied:
    "border-cyan-500/35 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
  interested:
    "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  not_interested:
    "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  follow_up_needed:
    "border-orange-500/35 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  collaborating:
    "border-foreground/30 bg-primary text-primary-foreground font-semibold",
};

export function OutreachStatusBadge({
  status,
  className = "",
}: {
  status: CanonicalOutreachStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={`text-[10px] ${STATUS_BADGE_CLASSES[status]} ${className}`}
    >
      {OUTREACH_STATUS_LABELS[status]}
    </Badge>
  );
}

const MESSAGE_STATE_CLASSES: Record<MessageState, string> = {
  draft: "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  approved:
    "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  sent: "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};

const MESSAGE_STATE_LABELS: Record<MessageState, string> = {
  draft: "Draft (Editable)",
  approved: "Approved · Ready to Copy",
  sent: "Sent · Immutable",
};

export function MessageStateBadge({ status }: { status: MessageState }) {
  return (
    <Badge
      variant="outline"
      className={`text-[10px] ${MESSAGE_STATE_CLASSES[status]}`}
    >
      {MESSAGE_STATE_LABELS[status]}
    </Badge>
  );
}
