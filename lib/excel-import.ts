import ExcelJS from "exceljs";
import type {
  BrandAssignmentInput,
  InfluencerInputPayload,
  ValidatedBrandAssignment,
  ValidatedInfluencerPayload,
  ValidationResult,
} from "./influencer-validation";
import type {
  CanonicalOutreachStatus,
  ExcelDetectedOutreachColumn,
  ExcelOutreachDetectionState,
  ExcelOutreachSignal,
  ExcelPreviewRow,
  ExcelPreviewSummary,
  ImportColumnMapping,
  OutreachMappingColumnKey,
} from "../types";

export interface ExcelColumnHeader {
  key: string;
  columnLetter: string;
  label: string;
}

export interface ParsedExcelRow {
  rowNumber: number;
  cells: Record<string, string>;
}

export interface ParsedWorksheet {
  name: string;
  headers: ExcelColumnHeader[];
  rows: ParsedExcelRow[];
}

export interface ParsedWorkbook {
  sheetNames: string[];
  worksheets: Record<string, ParsedWorksheet>;
}

export interface ValidatedImportRow {
  rowNumber: number;
  rawName: string;
  rawHandle: string;
  rawProfileUrl: string;
  classification: ExcelPreviewRow["classification"];
  reason: string | null;
  influencerPayload: ValidatedInfluencerPayload | null;
  brandAssignment: Omit<ValidatedBrandAssignment, "brandId"> | null;
  detectedOutreachStatus: CanonicalOutreachStatus;
  outreachDetectionState: ExcelOutreachDetectionState;
  outreachReason: string | null;
  willUpdateExistingStatus: boolean;
}

function columnNumberToLetter(colNum: number): string {
  let temp = colNum;
  let letter = "";
  while (temp > 0) {
    const rem = (temp - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    temp = Math.floor((temp - 1) / 26);
  }
  return letter || "A";
}

function extractCellString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "object") {
    if ("hyperlink" in value && typeof value.hyperlink === "string") {
      return (value.hyperlink || value.text || "").trim();
    }
    if ("text" in value && typeof value.text === "string") {
      return value.text.trim();
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText
        .map((part) => part.text || "")
        .join("")
        .trim();
    }
    if ("result" in value && value.result !== undefined) {
      return extractCellString(value.result as ExcelJS.CellValue);
    }
  }
  return String(value).trim();
}

/**
 * Parses an .xlsx workbook buffer using ExcelJS on the server, preserving
 * worksheet names, column headers, and all non-empty data rows.
 */
export async function parseExcelBuffer(
  buffer: ArrayBuffer | Uint8Array
): Promise<ParsedWorkbook> {
  const workbook = new ExcelJS.Workbook();
  const nodeBuffer =
    buffer instanceof Uint8Array
      ? Buffer.from(buffer)
      : Buffer.from(new Uint8Array(buffer));
  await workbook.xlsx.load(nodeBuffer as unknown as ArrayBuffer);

  const sheetNames: string[] = [];
  const worksheets: Record<string, ParsedWorksheet> = {};

  for (const worksheet of workbook.worksheets) {
    const rawRows: Array<{ rowNumber: number; cols: Map<number, string> }> = [];
    let maxCol = 0;

    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const cols = new Map<number, string>();
      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        const text = extractCellString(cell.value);
        if (text !== "") {
          cols.set(colNumber, text);
          if (colNumber > maxCol) {
            maxCol = colNumber;
          }
        }
      });

      if (cols.size > 0) {
        rawRows.push({ rowNumber, cols });
      }
    });

    if (rawRows.length === 0) {
      continue;
    }

    const headerRow = rawRows[0];
    const headers: ExcelColumnHeader[] = [];
    const colIndices = Array.from(headerRow.cols.keys()).sort((a, b) => a - b);

    // Also include any populated data columns not present in header row
    const seenCols = new Set<number>(colIndices);
    for (let i = 1; i < rawRows.length; i++) {
      for (const colNum of rawRows[i].cols.keys()) {
        if (!seenCols.has(colNum)) {
          seenCols.add(colNum);
          colIndices.push(colNum);
        }
      }
    }
    colIndices.sort((a, b) => a - b);

    for (const colNum of colIndices) {
      const columnLetter = columnNumberToLetter(colNum);
      const headerText = headerRow.cols.get(colNum) ?? "";
      headers.push({
        key: columnLetter,
        columnLetter,
        label: headerText || `Column ${columnLetter}`,
      });
    }

    const rows: ParsedExcelRow[] = [];
    for (let i = 1; i < rawRows.length; i++) {
      const raw = rawRows[i];
      const cells: Record<string, string> = {};
      let hasAnyValue = false;

      for (const header of headers) {
        const colIdx = columnLetterToNumber(header.columnLetter);
        const val = raw.cols.get(colIdx) ?? "";
        if (val !== "") {
          hasAnyValue = true;
        }
        cells[header.key] = val;
      }

      if (hasAnyValue) {
        rows.push({
          rowNumber: raw.rowNumber,
          cells,
        });
      }
    }

    sheetNames.push(worksheet.name);
    worksheets[worksheet.name] = {
      name: worksheet.name,
      headers,
      rows,
    };
  }

  return { sheetNames, worksheets };
}

function columnLetterToNumber(letter: string): number {
  let num = 0;
  for (let i = 0; i < letter.length; i++) {
    num = num * 26 + (letter.charCodeAt(i) - 64);
  }
  return num;
}

const OUTREACH_MAPPING_DEFINITIONS: {
  key: OutreachMappingColumnKey;
  label: string;
}[] = [
  { key: "outreachStatus", label: "Outreach Status" },
  { key: "outreachSent", label: "Sent / Contacted" },
  { key: "outreachSeen", label: "Seen / Read" },
  { key: "outreachReplied", label: "Replied / Responded" },
  { key: "outreachInterested", label: "Interested" },
  { key: "outreachNotInterested", label: "Not Interested" },
  { key: "outreachFollowUp", label: "Follow-up Needed" },
  { key: "outreachCollaborating", label: "Collaborating" },
];

const OUTREACH_PRECEDENCE: CanonicalOutreachStatus[] = [
  "collaborating",
  "interested",
  "not_interested",
  "replied",
  "seen",
  "sent",
  "follow_up_needed",
  "draft_ready",
  "not_contacted",
];

const OUTREACH_PROGRESSION_RANK: Record<CanonicalOutreachStatus, number> = {
  not_contacted: 0,
  draft_ready: 1,
  sent: 2,
  seen: 3,
  follow_up_needed: 3.5,
  replied: 4,
  interested: 5,
  not_interested: 5,
  collaborating: 6,
};

const OUTREACH_STATUS_LABELS_MAP: Record<CanonicalOutreachStatus, string> = {
  not_contacted: "Not Contacted",
  draft_ready: "Draft Ready",
  sent: "Sent",
  seen: "Seen",
  replied: "Replied",
  interested: "Interested",
  not_interested: "Not Interested",
  follow_up_needed: "Follow-up Needed",
  collaborating: "Collaborating",
};

const BLANK_CELL_TOKENS = new Set(["", "-", "—", "–", "n/a", "na", "null", "nil"]);
const POSITIVE_TOKENS = new Set(["yes", "y", "true", "1", "✓", "✔", "☑"]);
const NEGATIVE_TOKENS = new Set([
  "no",
  "n",
  "false",
  "0",
  "✗",
  "✘",
  "no reply",
  "no response",
  "did not reply",
  "not replied",
]);

function createEmptyOutreachCounts(): Record<CanonicalOutreachStatus, number> {
  return {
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
}

/**
 * Normalizes column headers and status strings by collapsing separators and punctuation.
 */
export function normalizeOutreachToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[_\-/( )]+/g, " ")
    .replace(/[?!.:,;'"`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseExplicitOutreachStatus(raw: string): CanonicalOutreachStatus | null {
  const norm = normalizeOutreachToken(raw);
  if (!norm) return null;

  const aliases: Record<string, CanonicalOutreachStatus> = {
    "not contacted": "not_contacted",
    "uncontacted": "not_contacted",
    "no outreach": "not_contacted",
    "draft ready": "draft_ready",
    "drafted": "draft_ready",
    "draft": "draft_ready",
    "sent": "sent",
    "message sent": "sent",
    "dm sent": "sent",
    "outreach sent": "sent",
    "contacted": "sent",
    "seen": "seen",
    "read": "seen",
    "message seen": "seen",
    "dm seen": "seen",
    "replied": "replied",
    "responded": "replied",
    "response received": "replied",
    "reply received": "replied",
    "interested": "interested",
    "collaboration interested": "interested",
    "collab interested": "interested",
    "interested in paid collab": "interested",
    "interested in collab": "interested",
    "interested in collaboration": "interested",
    "interested in barter": "interested",
    "positive response": "interested",
    "very interested": "interested",
    "not interested": "not_interested",
    "declined": "not_interested",
    "uninterested": "not_interested",
    "no interest": "not_interested",
    "follow up needed": "follow_up_needed",
    "follow up required": "follow_up_needed",
    "needs follow up": "follow_up_needed",
    "follow up": "follow_up_needed",
    "followup needed": "follow_up_needed",
    "followup required": "follow_up_needed",
    "followup": "follow_up_needed",
    "collaborating": "collaborating",
    "active collaboration": "collaborating",
    "collaboration": "collaborating",
    "onboarded": "collaborating",
  };

  return aliases[norm] ?? null;
}

function isValidCalendarDateString(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /^\d+$/.test(trimmed)) return false;

  // Accept ISO dates (from ExcelJS Date objects) and common calendar date formats.
  const isoLike = /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(trimmed);
  const slashOrDash = /^(\d{1,4})[/-](\d{1,2})[/-](\d{1,4})$/.exec(trimmed);
  const monthName = /^(?:\d{1,2}\s+)?[A-Za-z]{3,9}\s+\d{1,2}(?:,?\s+\d{4})?$|^\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}$/.test(
    trimmed
  );

  if (slashOrDash) {
    const a = Number(slashOrDash[1]);
    const b = Number(slashOrDash[2]);
    const c = Number(slashOrDash[3]);
    const year = a >= 1000 ? a : c;
    const month = a >= 1000 ? b : b > 12 ? a : b;
    const day = a >= 1000 ? c : b > 12 ? b : a;
    if (year < 2015 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
      return false;
    }
    return true;
  }

  if (!isoLike && !monthName) {
    return false;
  }

  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return false;
  const year = new Date(parsed).getUTCFullYear();
  return year >= 2015 && year <= 2100;
}

function columnKeyToBaseStatus(columnKey: OutreachMappingColumnKey): CanonicalOutreachStatus | null {
  switch (columnKey) {
    case "outreachSent":
      return "sent";
    case "outreachSeen":
      return "seen";
    case "outreachReplied":
      return "replied";
    case "outreachInterested":
      return "interested";
    case "outreachNotInterested":
      return "not_interested";
    case "outreachFollowUp":
      return "follow_up_needed";
    case "outreachCollaborating":
      return "collaborating";
    case "outreachStatus":
      return null;
  }
}

/**
 * Parses a single outreach cell value according to its mapped column role.
 * Returns null for blank cells, and marks arbitrary unrecognized text as `ambiguous`.
 */
export function parseOutreachCellSignal(
  rawValue: string,
  columnKey: OutreachMappingColumnKey,
  columnHeader: string
): ExcelOutreachSignal | null {
  const trimmed = rawValue.trim();
  const normalized = normalizeOutreachToken(trimmed);

  if (BLANK_CELL_TOKENS.has(trimmed.toLowerCase()) || BLANK_CELL_TOKENS.has(normalized)) {
    return null;
  }

  const baseStatus = columnKeyToBaseStatus(columnKey);

  // Explicit canonical/alias strings take top priority (handles e.g. "Not Interested" inside Interested column or status values inside Message Status).
  const explicitStatus = parseExplicitOutreachStatus(trimmed);
  if (explicitStatus) {
    return {
      columnKey,
      columnHeader,
      rawValue: trimmed,
      parsedKind: "explicit_status",
      mappedStatus: explicitStatus,
    };
  }

  // Negative boolean values ("No", "False", "0")
  if (NEGATIVE_TOKENS.has(trimmed.toLowerCase()) || NEGATIVE_TOKENS.has(normalized)) {
    return {
      columnKey,
      columnHeader,
      rawValue: trimmed,
      parsedKind: "negative",
      mappedStatus: baseStatus,
    };
  }

  // Positive boolean values ("Yes", "True", "1")
  if (POSITIVE_TOKENS.has(trimmed.toLowerCase()) || POSITIVE_TOKENS.has(normalized)) {
    if (baseStatus) {
      return {
        columnKey,
        columnHeader,
        rawValue: trimmed,
        parsedKind: "positive",
        mappedStatus: baseStatus,
      };
    }
    return {
      columnKey,
      columnHeader,
      rawValue: trimmed,
      parsedKind: "ambiguous",
      mappedStatus: null,
    };
  }

  // Valid calendar dates in Sent / Seen / Replied date columns
  if (
    (columnKey === "outreachSent" ||
      columnKey === "outreachSeen" ||
      columnKey === "outreachReplied") &&
    isValidCalendarDateString(trimmed) &&
    baseStatus
  ) {
    return {
      columnKey,
      columnHeader,
      rawValue: trimmed,
      parsedKind: "date",
      mappedStatus: baseStatus,
    };
  }

  // Never classify arbitrary non-empty text as a positive status.
  return {
    columnKey,
    columnHeader,
    rawValue: trimmed,
    parsedKind: "ambiguous",
    mappedStatus: null,
  };
}

/**
 * Checks whether updating an existing CRM outreach status with an incoming Excel status
 * represents a safe forward progression (never downgrading or resetting on blanks).
 */
export function canProgressOutreachStatus(
  currentStatus: CanonicalOutreachStatus,
  incomingStatus: CanonicalOutreachStatus
): boolean {
  if (currentStatus === incomingStatus) {
    return false;
  }
  return OUTREACH_PROGRESSION_RANK[incomingStatus] > OUTREACH_PROGRESSION_RANK[currentStatus];
}

function resolveRowOutreachEvaluation(
  row: ParsedExcelRow,
  mapping: ImportColumnMapping,
  headerLabelByKey: ReadonlyMap<string, string>,
  existingOutreachStatus: CanonicalOutreachStatus | null,
  manualOverride?: CanonicalOutreachStatus
): {
  detectedOutreachStatus: CanonicalOutreachStatus;
  outreachDetectionState: ExcelOutreachDetectionState;
  outreachSignals: ExcelOutreachSignal[];
  outreachReason: string | null;
  willUpdateExistingStatus: boolean;
} {
  const signals: ExcelOutreachSignal[] = [];

  for (const def of OUTREACH_MAPPING_DEFINITIONS) {
    const colKey = mapping[def.key];
    if (!colKey) continue;
    const rawValue = (row.cells[colKey] ?? "").trim();
    if (!rawValue) continue;
    const headerLabel = headerLabelByKey.get(colKey) ?? def.label;
    const signal = parseOutreachCellSignal(rawValue, def.key, headerLabel);
    if (signal) {
      signals.push(signal);
    }
  }

  if (manualOverride) {
    const willUpdate = existingOutreachStatus
      ? canProgressOutreachStatus(existingOutreachStatus, manualOverride)
      : false;
    return {
      detectedOutreachStatus: manualOverride,
      outreachDetectionState: "manual_override",
      outreachSignals: signals,
      outreachReason: existingOutreachStatus && !willUpdate && existingOutreachStatus !== manualOverride
        ? `Manual override (${OUTREACH_STATUS_LABELS_MAP[manualOverride]}) ignored for existing CRM status (${OUTREACH_STATUS_LABELS_MAP[existingOutreachStatus]}) because downgrades are blocked`
        : `Manually set to ${OUTREACH_STATUS_LABELS_MAP[manualOverride]}`,
      willUpdateExistingStatus: willUpdate,
    };
  }

  if (signals.length === 0) {
    return {
      detectedOutreachStatus: "not_contacted",
      outreachDetectionState: "no_status_info",
      outreachSignals: [],
      outreachReason: null,
      willUpdateExistingStatus: false,
    };
  }

  const ambiguousSignal = signals.find((s) => s.parsedKind === "ambiguous");
  if (ambiguousSignal) {
    return {
      detectedOutreachStatus: "not_contacted",
      outreachDetectionState: "review_required",
      outreachSignals: signals,
      outreachReason: `Unrecognized outreach value "${ambiguousSignal.rawValue}" in "${ambiguousSignal.columnHeader}" — manual review required`,
      willUpdateExistingStatus: false,
    };
  }

  const positiveStatuses = new Set<CanonicalOutreachStatus>();
  const negativeColumnStatuses = new Set<CanonicalOutreachStatus>();
  const explicitStatuses = new Set<CanonicalOutreachStatus>();

  for (const signal of signals) {
    if (!signal.mappedStatus) continue;
    if (signal.parsedKind === "negative") {
      negativeColumnStatuses.add(signal.mappedStatus);
    } else if (signal.parsedKind === "explicit_status") {
      explicitStatuses.add(signal.mappedStatus);
      positiveStatuses.add(signal.mappedStatus);
    } else {
      positiveStatuses.add(signal.mappedStatus);
    }
  }

  // Detect logical contradictions across columns.
  const conflictReasons: string[] = [];

  if (
    (positiveStatuses.has("interested") || positiveStatuses.has("collaborating")) &&
    positiveStatuses.has("not_interested")
  ) {
    conflictReasons.push("Conflicting Interested and Not Interested values");
  }

  if (
    (explicitStatuses.has("not_contacted") || explicitStatuses.has("draft_ready")) &&
    (["sent", "seen", "replied", "interested", "not_interested", "collaborating"] as const).some(
      (s) => positiveStatuses.has(s)
    )
  ) {
    conflictReasons.push("Explicit Not Contacted/Draft value conflicts with active outreach flags");
  }

  if (
    negativeColumnStatuses.has("sent") &&
    (["seen", "replied", "interested", "not_interested", "collaborating"] as const).some((s) =>
      positiveStatuses.has(s)
    )
  ) {
    conflictReasons.push("Message Sent is marked No while later outreach stage is Yes");
  }

  if (negativeColumnStatuses.has("seen") && positiveStatuses.has("replied")) {
    conflictReasons.push("Seen is marked No while Replied is marked Yes");
  }

  if (negativeColumnStatuses.has("replied") && positiveStatuses.has("interested")) {
    conflictReasons.push("Replied is marked No while Interested is marked Yes");
  }

  if (
    explicitStatuses.size > 1 &&
    explicitStatuses.has("not_interested") &&
    (explicitStatuses.has("interested") || explicitStatuses.has("collaborating"))
  ) {
    conflictReasons.push("Multiple explicit status columns disagree");
  }

  // Explicit status column stating an earlier negative or lower explicit stage while boolean column asserts an incompatible outcome:
  const outreachStatusSignal = signals.find(
    (s) => s.columnKey === "outreachStatus" && s.parsedKind === "explicit_status" && s.mappedStatus
  );
  if (
    outreachStatusSignal?.mappedStatus === "not_interested" &&
    (positiveStatuses.has("interested") || positiveStatuses.has("collaborating"))
  ) {
    conflictReasons.push("Outreach Status is Not Interested while Interested/Collaborating is Yes");
  }

  if (conflictReasons.length > 0) {
    return {
      detectedOutreachStatus: "not_contacted",
      outreachDetectionState: "review_required",
      outreachSignals: signals,
      outreachReason: `${conflictReasons[0]} — manual review required`,
      willUpdateExistingStatus: false,
    };
  }

  // Apply strict non-inferring precedence across present signals.
  if (positiveStatuses.size > 0) {
    const resolved =
      OUTREACH_PRECEDENCE.find((status) => positiveStatuses.has(status)) ?? "not_contacted";
    const willUpdate = existingOutreachStatus
      ? canProgressOutreachStatus(existingOutreachStatus, resolved)
      : false;
    return {
      detectedOutreachStatus: resolved,
      outreachDetectionState: "detected",
      outreachSignals: signals,
      outreachReason:
        existingOutreachStatus && existingOutreachStatus !== resolved && !willUpdate
          ? `Detected ${OUTREACH_STATUS_LABELS_MAP[resolved]}, kept existing CRM status (${OUTREACH_STATUS_LABELS_MAP[existingOutreachStatus]})`
          : null,
      willUpdateExistingStatus: willUpdate,
    };
  }

  // Only explicit negative flags present (e.g. Sent = No)
  return {
    detectedOutreachStatus: "not_contacted",
    outreachDetectionState: "detected",
    outreachSignals: signals,
    outreachReason: existingOutreachStatus && existingOutreachStatus !== "not_contacted"
      ? `Negative outreach flags do not downgrade existing CRM status (${OUTREACH_STATUS_LABELS_MAP[existingOutreachStatus]})`
      : "Explicit negative outreach flags mapped to Not Contacted",
    willUpdateExistingStatus: false,
  };
}

function findMatchingHeader(
  headers: ExcelColumnHeader[],
  exactCandidates: string[],
  substringCandidates: string[],
  excludedKeys?: ReadonlySet<string>
): string | null {
  const normalizedHeaders = headers
    .filter((h) => !excludedKeys?.has(h.key))
    .map((h) => ({
      key: h.key,
      rawNorm: h.label.trim().toLowerCase(),
      norm: normalizeOutreachToken(h.label),
    }));

  for (const exact of exactCandidates) {
    const exactNorm = normalizeOutreachToken(exact);
    const match = normalizedHeaders.find(
      (h) => h.rawNorm === exact || h.norm === exactNorm
    );
    if (match) return match.key;
  }

  for (const sub of substringCandidates) {
    const subNorm = normalizeOutreachToken(sub);
    const match = normalizedHeaders.find(
      (h) => h.rawNorm.includes(sub) || h.norm.includes(subNorm)
    );
    if (match) return match.key;
  }

  return null;
}

function columnHasRecognizableOutreachValues(
  colKey: string,
  columnKind: OutreachMappingColumnKey,
  rows?: ParsedExcelRow[]
): boolean {
  if (!rows || rows.length === 0) {
    return true;
  }

  let nonEmptyCount = 0;
  let recognizedCount = 0;

  for (const row of rows) {
    const val = (row.cells[colKey] ?? "").trim();
    if (!val || BLANK_CELL_TOKENS.has(val.toLowerCase())) continue;
    nonEmptyCount++;
    const signal = parseOutreachCellSignal(val, columnKind, colKey);
    if (signal && signal.parsedKind !== "ambiguous") {
      recognizedCount++;
    }
    if (nonEmptyCount >= 25) break;
  }

  if (nonEmptyCount === 0) return true;
  return recognizedCount > 0;
}

/**
 * Automatically detects likely column mappings from worksheet headers and cell values,
 * supporting both creator profile columns and outreach status tracking columns.
 */
export function autoDetectColumnMapping(
  headers: ExcelColumnHeader[],
  rows?: ParsedExcelRow[]
): ImportColumnMapping {
  const nameCol =
    findMatchingHeader(
      headers,
      ["influencer name", "creator name", "name", "influencer", "creator"],
      ["influencer name", "creator name", "name"]
    ) ?? headers[0]?.key ?? "";

  const handleCol =
    findMatchingHeader(
      headers,
      [
        "instagram id",
        "instagram handle",
        "handle",
        "ig handle",
        "username",
        "instagram",
        "profile url",
        "instagram url",
      ],
      ["instagram id", "handle", "instagram", "username", "ig"]
    ) ?? headers[1]?.key ?? "";

  const profileUrlCol = findMatchingHeader(
    headers,
    [
      "profile url",
      "instagram url",
      "instagram link",
      "profile link",
      "url",
      "instagram id",
    ],
    ["profile url", "instagram url", "instagram id", "url", "link"]
  );

  // Reserve outreach headers sequentially to prevent cross-mapping.
  const usedOutreachKeys = new Set<string>();
  const nonNoteHeaders = headers.filter((h) => {
    const norm = normalizeOutreachToken(h.label);
    return !norm.endsWith("note") && !norm.endsWith("notes") && !norm.includes("comment");
  });

  // 1. General Outreach / Message Status column
  let outreachStatusCol = findMatchingHeader(
    nonNoteHeaders,
    ["outreach status", "message status", "dm status", "contact status", "pipeline status"],
    ["outreach status", "message status", "dm status", "contact status"],
    usedOutreachKeys
  );
  if (!outreachStatusCol) {
    const genericStatusKey = findMatchingHeader(
      nonNoteHeaders,
      ["status"],
      [],
      usedOutreachKeys
    );
    if (
      genericStatusKey &&
      rows &&
      rows.length > 0 &&
      columnHasRecognizableOutreachValues(genericStatusKey, "outreachStatus", rows)
    ) {
      // Check explicitly that non-empty values contain outreach status words (not solely active/inactive).
      const hasExplicitOutreachWord = rows.some((r) =>
        Boolean(parseExplicitOutreachStatus(r.cells[genericStatusKey] ?? ""))
      );
      if (hasExplicitOutreachWord) {
        outreachStatusCol = genericStatusKey;
      }
    }
  }
  if (outreachStatusCol) usedOutreachKeys.add(outreachStatusCol);

  // 2. Collaborating
  const outreachCollaboratingCol = findMatchingHeader(
    nonNoteHeaders,
    ["collaborating", "active collaboration", "collaboration status", "onboarded", "confirmed"],
    ["collaborating", "active collaboration"],
    usedOutreachKeys
  );
  if (outreachCollaboratingCol) usedOutreachKeys.add(outreachCollaboratingCol);

  // 3. Not Interested (detect BEFORE Interested so "Not Interested" isn't captured by Interested)
  const outreachNotInterestedCol = findMatchingHeader(
    nonNoteHeaders,
    ["not interested", "declined", "uninterested", "no interest"],
    ["not interested", "uninterested"],
    usedOutreachKeys
  );
  if (outreachNotInterestedCol) usedOutreachKeys.add(outreachNotInterestedCol);

  // 4. Interested
  const outreachInterestedCol = findMatchingHeader(
    nonNoteHeaders,
    [
      "interested",
      "collaboration interested",
      "collab interested",
      "positive response",
      "interest",
    ],
    ["collaboration interested", "positive response", "interested"],
    usedOutreachKeys
  );
  if (outreachInterestedCol) usedOutreachKeys.add(outreachInterestedCol);

  // 5. Replied
  const outreachRepliedCol = findMatchingHeader(
    nonNoteHeaders,
    [
      "replied",
      "response received",
      "responded",
      "reply received",
      "reply status",
      "reply",
    ],
    ["response received", "reply received", "replied", "responded"],
    usedOutreachKeys
  );
  if (outreachRepliedCol) usedOutreachKeys.add(outreachRepliedCol);

  // 6. Seen
  const outreachSeenCol = findMatchingHeader(
    nonNoteHeaders,
    ["seen", "read", "message seen", "dm seen", "seen status", "read status"],
    ["message seen", "dm seen"],
    usedOutreachKeys
  );
  if (outreachSeenCol) usedOutreachKeys.add(outreachSeenCol);

  // 7. Follow-up Needed
  const outreachFollowUpCol = findMatchingHeader(
    nonNoteHeaders,
    [
      "follow up needed",
      "follow up",
      "follow up required",
      "needs follow up",
      "followup needed",
      "followup required",
      "followup",
    ],
    ["follow up", "followup"],
    usedOutreachKeys
  );
  if (outreachFollowUpCol) usedOutreachKeys.add(outreachFollowUpCol);

  // 8. Sent / Contacted
  const outreachSentCol = findMatchingHeader(
    nonNoteHeaders,
    [
      "message sent",
      "dm sent",
      "outreach sent",
      "sent",
      "contacted",
      "sent status",
      "sent date",
      "date sent",
      "contacted date",
    ],
    ["message sent", "dm sent", "outreach sent", "date sent", "sent date", "contacted"],
    usedOutreachKeys
  );
  if (outreachSentCol) usedOutreachKeys.add(outreachSentCol);

  return {
    name: nameCol,
    handle: handleCol,
    profileUrl: profileUrlCol,
    niche: findMatchingHeader(headers, ["niche", "category"], ["niche", "category"]),
    location: findMatchingHeader(headers, ["location", "city", "country"], ["location", "city"]),
    email: findMatchingHeader(headers, ["email", "email address", "contact email"], ["email"]),
    followerCount: findMatchingHeader(
      headers,
      ["followers", "follower count", "follower_count"],
      ["follower"]
    ),
    avgLikes: findMatchingHeader(
      headers,
      ["avg likes", "average likes", "avg_likes"],
      ["avg like", "average like"]
    ),
    avgComments: findMatchingHeader(
      headers,
      ["avg comments", "average comments", "avg_comments"],
      ["avg comment", "average comment"]
    ),
    engagementRate: findMatchingHeader(
      headers,
      ["engagement rate", "engagement", "er", "engagement_rate"],
      ["engagement"]
    ),
    metricsSource: findMatchingHeader(
      headers,
      ["metrics source", "source"],
      ["metrics source"]
    ),
    generalNotes: findMatchingHeader(
      headers,
      ["general notes", "notes", "creator notes"],
      ["general note", "creator note"]
    ),
    internalNotes: findMatchingHeader(
      headers,
      ["internal notes", "brand notes", "budget preference"],
      ["internal note", "budget"]
    ),
    fitScore: findMatchingHeader(
      headers,
      ["fit score", "fit_score"],
      ["fit score"]
    ),
    outreachStatus: outreachStatusCol,
    outreachSent: outreachSentCol,
    outreachSeen: outreachSeenCol,
    outreachReplied: outreachRepliedCol,
    outreachInterested: outreachInterestedCol,
    outreachNotInterested: outreachNotInterestedCol,
    outreachFollowUp: outreachFollowUpCol,
    outreachCollaborating: outreachCollaboratingCol,
  };
}

export interface ImportRowValidators {
  validateInfluencerPayload: (
    input: InfluencerInputPayload
  ) => ValidationResult<ValidatedInfluencerPayload>;
  validateBrandAssignmentInput: (
    input: BrandAssignmentInput
  ) => ValidationResult<ValidatedBrandAssignment>;
}

export interface EvaluateImportOptions {
  headers?: ExcelColumnHeader[];
  existingOutreachByInfluencerId?: ReadonlyMap<string, CanonicalOutreachStatus>;
  manualStatusOverrides?: ReadonlyMap<number, CanonicalOutreachStatus>;
}

/**
 * Validates all parsed worksheet rows against v4.2 schema constraints, detects
 * in-file duplicate handles, evaluates outreach statuses, and compares against
 * existing Supabase records.
 */
export function evaluateImportRows(
  rows: ParsedExcelRow[],
  mapping: ImportColumnMapping,
  targetBrandId: string,
  existingInfluencerIdsByHandle: ReadonlyMap<string, string>,
  existingBrandInfluencerIds: ReadonlySet<string>,
  validators: ImportRowValidators,
  options?: EvaluateImportOptions
): {
  summary: ExcelPreviewSummary;
  evaluatedRows: ValidatedImportRow[];
} {
  const { validateInfluencerPayload, validateBrandAssignmentInput } = validators;
  const headerLabelByKey = new Map<string, string>();
  for (const h of options?.headers ?? []) {
    headerLabelByKey.set(h.key, h.label);
  }
  const existingOutreachByInfluencerId = options?.existingOutreachByInfluencerId;
  const manualStatusOverrides = options?.manualStatusOverrides;

  const detectedOutreachColumns: ExcelDetectedOutreachColumn[] = [];
  for (const def of OUTREACH_MAPPING_DEFINITIONS) {
    const colKey = mapping[def.key];
    if (colKey) {
      detectedOutreachColumns.push({
        key: def.key,
        label: def.label,
        header: headerLabelByKey.get(colKey) ?? `Column ${colKey}`,
      });
    }
  }

  const seenInFile = new Map<string, number>();
  const evaluatedRows: ValidatedImportRow[] = [];
  const previewRows: ExcelPreviewRow[] = [];

  let validNewCount = 0;
  let validLinkExistingCount = 0;
  let duplicateInFileCount = 0;
  let duplicateExistingBrandCount = 0;
  let invalidCount = 0;
  const outreachStatusCounts = createEmptyOutreachCounts();
  let withOutreachStatusCount = 0;
  let noOutreachStatusCount = 0;
  let manualReviewCount = 0;
  let existingStatusUpdateCount = 0;

  const getCell = (row: ParsedExcelRow, colKey: string | null | undefined): string => {
    if (!colKey) return "";
    return (row.cells[colKey] ?? "").trim();
  };

  for (const row of rows) {
    const rawName = getCell(row, mapping.name);
    const rawHandle = getCell(row, mapping.handle);
    const rawProfileUrl = getCell(row, mapping.profileUrl);

    const effectiveProfileUrl =
      mapping.profileUrl &&
      mapping.profileUrl === mapping.handle &&
      !/^https?:\/\//i.test(rawProfileUrl)
        ? null
        : rawProfileUrl || null;

    const payloadValidation = validateInfluencerPayload({
      name: rawName,
      handle: rawHandle,
      profileUrl: effectiveProfileUrl,
      niche: getCell(row, mapping.niche) || null,
      location: getCell(row, mapping.location) || null,
      email: getCell(row, mapping.email) || null,
      followerCount: getCell(row, mapping.followerCount) || null,
      avgLikes: getCell(row, mapping.avgLikes) || null,
      avgComments: getCell(row, mapping.avgComments) || null,
      engagementRate: getCell(row, mapping.engagementRate) || null,
      metricsSource: getCell(row, mapping.metricsSource) || null,
      generalNotes: getCell(row, mapping.generalNotes) || null,
    });

    if (!payloadValidation.ok) {
      invalidCount++;
      const evalOutreach = resolveRowOutreachEvaluation(
        row,
        mapping,
        headerLabelByKey,
        null,
        manualStatusOverrides?.get(row.rowNumber)
      );
      evaluatedRows.push({
        rowNumber: row.rowNumber,
        rawName,
        rawHandle,
        rawProfileUrl,
        classification: "invalid",
        reason: payloadValidation.error,
        influencerPayload: null,
        brandAssignment: null,
        detectedOutreachStatus: evalOutreach.detectedOutreachStatus,
        outreachDetectionState: evalOutreach.outreachDetectionState,
        outreachReason: evalOutreach.outreachReason,
        willUpdateExistingStatus: false,
      });
      previewRows.push({
        rowNumber: row.rowNumber,
        rawName,
        rawHandle,
        rawProfileUrl,
        normalizedHandle: null,
        resolvedProfileUrl: null,
        classification: "invalid",
        reason: payloadValidation.error,
        existingOutreachStatus: null,
        detectedOutreachStatus: evalOutreach.detectedOutreachStatus,
        outreachDetectionState: evalOutreach.outreachDetectionState,
        outreachSignals: evalOutreach.outreachSignals,
        outreachReason: evalOutreach.outreachReason,
        willUpdateExistingStatus: false,
      });
      continue;
    }

    const brandValidation = validateBrandAssignmentInput({
      brandId: targetBrandId,
      status: "active",
      fitScore: getCell(row, mapping.fitScore) || null,
      internalNotes: getCell(row, mapping.internalNotes) || null,
    });

    if (!brandValidation.ok) {
      invalidCount++;
      const evalOutreach = resolveRowOutreachEvaluation(
        row,
        mapping,
        headerLabelByKey,
        null,
        manualStatusOverrides?.get(row.rowNumber)
      );
      evaluatedRows.push({
        rowNumber: row.rowNumber,
        rawName,
        rawHandle,
        rawProfileUrl,
        classification: "invalid",
        reason: brandValidation.error,
        influencerPayload: null,
        brandAssignment: null,
        detectedOutreachStatus: evalOutreach.detectedOutreachStatus,
        outreachDetectionState: evalOutreach.outreachDetectionState,
        outreachReason: evalOutreach.outreachReason,
        willUpdateExistingStatus: false,
      });
      previewRows.push({
        rowNumber: row.rowNumber,
        rawName,
        rawHandle,
        rawProfileUrl,
        normalizedHandle: payloadValidation.data.normalizedHandle,
        resolvedProfileUrl: payloadValidation.data.profileUrl,
        classification: "invalid",
        reason: brandValidation.error,
        existingOutreachStatus: null,
        detectedOutreachStatus: evalOutreach.detectedOutreachStatus,
        outreachDetectionState: evalOutreach.outreachDetectionState,
        outreachSignals: evalOutreach.outreachSignals,
        outreachReason: evalOutreach.outreachReason,
        willUpdateExistingStatus: false,
      });
      continue;
    }

    const normalizedHandle = payloadValidation.data.normalizedHandle;
    const firstRowNumber = seenInFile.get(normalizedHandle);

    if (firstRowNumber !== undefined) {
      duplicateInFileCount++;
      const reason = `Duplicate handle @${normalizedHandle} (already seen on row ${firstRowNumber})`;
      const evalOutreach = resolveRowOutreachEvaluation(
        row,
        mapping,
        headerLabelByKey,
        null,
        manualStatusOverrides?.get(row.rowNumber)
      );
      evaluatedRows.push({
        rowNumber: row.rowNumber,
        rawName,
        rawHandle,
        rawProfileUrl,
        classification: "duplicate_in_file",
        reason,
        influencerPayload: payloadValidation.data,
        brandAssignment: {
          status: brandValidation.data.status,
          fitScore: brandValidation.data.fitScore,
          fitRationale: brandValidation.data.fitRationale,
          internalNotes: brandValidation.data.internalNotes,
        },
        detectedOutreachStatus: evalOutreach.detectedOutreachStatus,
        outreachDetectionState: evalOutreach.outreachDetectionState,
        outreachReason: evalOutreach.outreachReason,
        willUpdateExistingStatus: false,
      });
      previewRows.push({
        rowNumber: row.rowNumber,
        rawName,
        rawHandle,
        rawProfileUrl,
        normalizedHandle,
        resolvedProfileUrl: payloadValidation.data.profileUrl,
        classification: "duplicate_in_file",
        reason,
        existingOutreachStatus: null,
        detectedOutreachStatus: evalOutreach.detectedOutreachStatus,
        outreachDetectionState: evalOutreach.outreachDetectionState,
        outreachSignals: evalOutreach.outreachSignals,
        outreachReason: evalOutreach.outreachReason,
        willUpdateExistingStatus: false,
      });
      continue;
    }

    seenInFile.set(normalizedHandle, row.rowNumber);

    const existingInfluencerId = existingInfluencerIdsByHandle.get(normalizedHandle);
    const existingOutreachStatus = existingInfluencerId
      ? existingOutreachByInfluencerId?.get(existingInfluencerId) ?? null
      : null;

    const evalOutreach = resolveRowOutreachEvaluation(
      row,
      mapping,
      headerLabelByKey,
      existingOutreachStatus,
      manualStatusOverrides?.get(row.rowNumber)
    );

    const recordOutreachCounters = () => {
      outreachStatusCounts[evalOutreach.detectedOutreachStatus]++;
      if (evalOutreach.outreachDetectionState === "no_status_info") {
        noOutreachStatusCount++;
      } else if (evalOutreach.outreachDetectionState === "review_required") {
        manualReviewCount++;
      } else {
        withOutreachStatusCount++;
      }
      if (evalOutreach.willUpdateExistingStatus) {
        existingStatusUpdateCount++;
      }
    };

    if (existingInfluencerId) {
      if (existingBrandInfluencerIds.has(existingInfluencerId)) {
        duplicateExistingBrandCount++;
        recordOutreachCounters();
        const reason = evalOutreach.willUpdateExistingStatus
          ? `Already associated with this brand — will update outreach status to ${OUTREACH_STATUS_LABELS_MAP[evalOutreach.detectedOutreachStatus]}`
          : "Already associated with this brand (creator skipped without overwriting)";
        evaluatedRows.push({
          rowNumber: row.rowNumber,
          rawName,
          rawHandle,
          rawProfileUrl,
          classification: "duplicate_existing_brand",
          reason,
          influencerPayload: payloadValidation.data,
          brandAssignment: {
            status: brandValidation.data.status,
            fitScore: brandValidation.data.fitScore,
            fitRationale: brandValidation.data.fitRationale,
            internalNotes: brandValidation.data.internalNotes,
          },
          detectedOutreachStatus: evalOutreach.detectedOutreachStatus,
          outreachDetectionState: evalOutreach.outreachDetectionState,
          outreachReason: evalOutreach.outreachReason,
          willUpdateExistingStatus: evalOutreach.willUpdateExistingStatus,
        });
        previewRows.push({
          rowNumber: row.rowNumber,
          rawName,
          rawHandle,
          rawProfileUrl,
          normalizedHandle,
          resolvedProfileUrl: payloadValidation.data.profileUrl,
          classification: "duplicate_existing_brand",
          reason,
          existingOutreachStatus,
          detectedOutreachStatus: evalOutreach.detectedOutreachStatus,
          outreachDetectionState: evalOutreach.outreachDetectionState,
          outreachSignals: evalOutreach.outreachSignals,
          outreachReason: evalOutreach.outreachReason,
          willUpdateExistingStatus: evalOutreach.willUpdateExistingStatus,
        });
      } else {
        validLinkExistingCount++;
        recordOutreachCounters();
        const reason =
          "Creator exists in organization catalog — will link to brand & initialize outreach";
        evaluatedRows.push({
          rowNumber: row.rowNumber,
          rawName,
          rawHandle,
          rawProfileUrl,
          classification: "valid_link_existing",
          reason,
          influencerPayload: payloadValidation.data,
          brandAssignment: {
            status: brandValidation.data.status,
            fitScore: brandValidation.data.fitScore,
            fitRationale: brandValidation.data.fitRationale,
            internalNotes: brandValidation.data.internalNotes,
          },
          detectedOutreachStatus: evalOutreach.detectedOutreachStatus,
          outreachDetectionState: evalOutreach.outreachDetectionState,
          outreachReason: evalOutreach.outreachReason,
          willUpdateExistingStatus: evalOutreach.willUpdateExistingStatus,
        });
        previewRows.push({
          rowNumber: row.rowNumber,
          rawName,
          rawHandle,
          rawProfileUrl,
          normalizedHandle,
          resolvedProfileUrl: payloadValidation.data.profileUrl,
          classification: "valid_link_existing",
          reason,
          existingOutreachStatus,
          detectedOutreachStatus: evalOutreach.detectedOutreachStatus,
          outreachDetectionState: evalOutreach.outreachDetectionState,
          outreachSignals: evalOutreach.outreachSignals,
          outreachReason: evalOutreach.outreachReason,
          willUpdateExistingStatus: evalOutreach.willUpdateExistingStatus,
        });
      }
      continue;
    }

    validNewCount++;
    recordOutreachCounters();
    evaluatedRows.push({
      rowNumber: row.rowNumber,
      rawName,
      rawHandle,
      rawProfileUrl,
      classification: "valid_new",
      reason: null,
      influencerPayload: payloadValidation.data,
      brandAssignment: {
        status: brandValidation.data.status,
        fitScore: brandValidation.data.fitScore,
        fitRationale: brandValidation.data.fitRationale,
        internalNotes: brandValidation.data.internalNotes,
      },
      detectedOutreachStatus: evalOutreach.detectedOutreachStatus,
      outreachDetectionState: evalOutreach.outreachDetectionState,
      outreachReason: evalOutreach.outreachReason,
      willUpdateExistingStatus: false,
    });
    previewRows.push({
      rowNumber: row.rowNumber,
      rawName,
      rawHandle,
      rawProfileUrl,
      normalizedHandle,
      resolvedProfileUrl: payloadValidation.data.profileUrl,
      classification: "valid_new",
      reason: null,
      existingOutreachStatus: null,
      detectedOutreachStatus: evalOutreach.detectedOutreachStatus,
      outreachDetectionState: evalOutreach.outreachDetectionState,
      outreachSignals: evalOutreach.outreachSignals,
      outreachReason: evalOutreach.outreachReason,
      willUpdateExistingStatus: false,
    });
  }

  return {
    summary: {
      totalRows: rows.length,
      validNewCount,
      validLinkExistingCount,
      duplicateInFileCount,
      duplicateExistingBrandCount,
      invalidCount,
      detectedOutreachColumns,
      outreachStatusCounts,
      withOutreachStatusCount,
      noOutreachStatusCount,
      manualReviewCount,
      existingStatusUpdateCount,
      rows: previewRows,
    },
    evaluatedRows,
  };
}
