import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import {
  autoDetectColumnMapping,
  canProgressOutreachStatus,
  evaluateImportRows,
  parseExcelBuffer,
  parseOutreachCellSignal,
} from "../lib/excel-import.ts";
import {
  validateBrandAssignmentInput,
  validateInfluencerPayload,
} from "../lib/influencer-validation.ts";

const validators = {
  validateInfluencerPayload,
  validateBrandAssignmentInput,
};

const WORKBOOK_PATH = path.resolve(
  process.cwd(),
  "data/imports/Influncers check - ARUN GOVIND.xlsx"
);
const hasLocalWorkbook = fs.existsSync(WORKBOOK_PATH);
const TARGET_BRAND_ID = "11111111-1111-4111-8111-111111111111";

describe("Excel import parser & validator", () => {
  it(
    "parses the actual LA GLAMOR workbook accurately",
    {
      skip: hasLocalWorkbook
        ? false
        : "Local LA GLAMOR workbook is absent (gitignored)",
    },
    async () => {
    const buffer = fs.readFileSync(WORKBOOK_PATH);
    const workbook = await parseExcelBuffer(buffer);

    assert.deepStrictEqual(workbook.sheetNames, ["Sheet1"]);
    const sheet = workbook.worksheets["Sheet1"];
    assert.ok(sheet);
    assert.strictEqual(sheet.rows.length, 230);

    const mapping = autoDetectColumnMapping(sheet.headers, sheet.rows);
    assert.strictEqual(mapping.name, "A");
    assert.strictEqual(mapping.handle, "B");
    assert.strictEqual(mapping.profileUrl, "B");
    assert.strictEqual(mapping.outreachStatus, null);
    assert.strictEqual(mapping.outreachSent, "C");
    assert.strictEqual(mapping.outreachSeen, null);
    assert.strictEqual(mapping.outreachReplied, null);
    assert.strictEqual(mapping.outreachInterested, "D");
    assert.strictEqual(mapping.outreachFollowUp, null);

    const { summary } = evaluateImportRows(
      sheet.rows,
      mapping,
      TARGET_BRAND_ID,
      new Map(),
      new Set(),
      validators,
      { headers: sheet.headers }
    );

    assert.strictEqual(summary.totalRows, 230);
    assert.strictEqual(summary.validNewCount, 222);
    assert.strictEqual(summary.duplicateInFileCount, 8);
    assert.strictEqual(summary.validLinkExistingCount, 0);
    assert.strictEqual(summary.duplicateExistingBrandCount, 0);
    assert.strictEqual(summary.invalidCount, 0);
    assert.strictEqual(summary.detectedOutreachColumns.length, 2);
    assert.strictEqual(summary.withOutreachStatusCount, 222);
    assert.strictEqual(summary.noOutreachStatusCount, 0);
    assert.strictEqual(summary.manualReviewCount, 0);
    assert.strictEqual(summary.outreachStatusCounts.sent, 198);
    assert.strictEqual(summary.outreachStatusCounts.interested, 20);
    assert.strictEqual(summary.outreachStatusCounts.not_interested, 4);
  });

  it("classifies existing org creators, brand duplicates, and invalid rows", () => {
    const mapping = {
      name: "A",
      handle: "B",
      profileUrl: "B",
      niche: null,
      location: null,
      email: null,
      followerCount: "C",
      avgLikes: null,
      avgComments: null,
      engagementRate: null,
      metricsSource: null,
      generalNotes: null,
      internalNotes: null,
      fitScore: null,
    };

    const rows = [
      {
        rowNumber: 2,
        cells: {
          A: "Creator One",
          B: "https://www.instagram.com/creator_one/",
          C: "12000",
        },
      },
      {
        rowNumber: 3,
        cells: {
          A: "Creator Two",
          B: "https://instagram.com/creator_two",
          C: "25000",
        },
      },
      {
        rowNumber: 4,
        cells: {
          A: "Creator Two Dup",
          B: "@creator_two",
          C: "25000",
        },
      },
      {
        rowNumber: 5,
        cells: {
          A: "",
          B: "@missing_name",
          C: "1000",
        },
      },
      {
        rowNumber: 6,
        cells: {
          A: "Bad URL Creator",
          B: "https://tiktok.com/@notinstagram",
          C: "1000",
        },
      },
    ];

    const existingHandles = new Map([
      ["creator_one", "inf-1"],
      ["creator_two", "inf-2"],
    ]);
    const existingBrandLinks = new Set(["inf-1"]);

    const { summary } = evaluateImportRows(
      rows,
      mapping,
      TARGET_BRAND_ID,
      existingHandles,
      existingBrandLinks,
      validators
    );

    assert.strictEqual(summary.totalRows, 5);
    assert.strictEqual(summary.duplicateExistingBrandCount, 1);
    assert.strictEqual(summary.validLinkExistingCount, 1);
    assert.strictEqual(summary.duplicateInFileCount, 1);
    assert.strictEqual(summary.invalidCount, 2);
    assert.strictEqual(summary.validNewCount, 0);
  });

  it("auto-detects outreach header variants and parses boolean, date, explicit, blank, and arbitrary values", async () => {
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("Outreach");
    sheet.addRow([
      "Creator Name",
      "IG Handle",
      "Message sent",
      "DM seen",
      "Response received",
      "Collaboration interested",
      "Follow-up needed",
      "Not interested",
      "Collaborating",
      "General notes",
    ]);
    sheet.addRow(["Sent Date Creator", "@sent_date", new Date("2026-10-12"), "", "", "", "", "", "", "Sent on Oct 12"]);
    sheet.addRow(["Seen Creator", "@seen_only", "Yes", "1", "", "", "", "", "", ""]);
    sheet.addRow(["Replied Creator", "@replied_only", "true", "yes", "Responded", "", "", "", "", ""]);
    sheet.addRow(["Interested Creator", "@interested_only", "Yes", "Yes", "Yes", "Yes", "", "", "", ""]);
    sheet.addRow(["Collaborating Creator", "@collab_creator", "Yes", "Yes", "Yes", "Yes", "", "", "Yes", ""]);
    sheet.addRow(["FollowUp Creator", "@followup_creator", "", "", "", "", "Yes", "", "", ""]);
    sheet.addRow(["Blank Creator", "@blank_creator", "", "", "", "", "", "", "", ""]);
    sheet.addRow(["Negative Creator", "@neg_creator", "No", "No", "No", "", "", "", "", ""]);
    sheet.addRow(["Arbitrary Creator", "@arb_creator", "maybe next week", "", "", "", "", "", "", ""]);
    sheet.addRow(["Conflict Creator", "@conflict_creator", "Yes", "Yes", "Yes", "Yes", "", "Yes", "", ""]);
    sheet.addRow(["SeenNoSent Creator", "@contradict_creator", "No", "Yes", "", "", "", "", "", ""]);

    const arrayBuffer = await wb.xlsx.writeBuffer();
    const parsed = await parseExcelBuffer(arrayBuffer);
    const ws = parsed.worksheets["Outreach"];
    const mapping = autoDetectColumnMapping(ws.headers, ws.rows);

    assert.strictEqual(mapping.outreachSent, "C");
    assert.strictEqual(mapping.outreachSeen, "D");
    assert.strictEqual(mapping.outreachReplied, "E");
    assert.strictEqual(mapping.outreachInterested, "F");
    assert.strictEqual(mapping.outreachFollowUp, "G");
    assert.strictEqual(mapping.outreachNotInterested, "H");
    assert.strictEqual(mapping.outreachCollaborating, "I");
    assert.strictEqual(mapping.generalNotes, "J");

    // Arbitrary text must never become a positive outreach signal.
    const arbSignal = parseOutreachCellSignal("maybe next week", "outreachSent", "Message sent");
    assert.strictEqual(arbSignal?.parsedKind, "ambiguous");
    assert.strictEqual(arbSignal?.mappedStatus, null);

    const { summary } = evaluateImportRows(
      ws.rows,
      mapping,
      TARGET_BRAND_ID,
      new Map(),
      new Set(),
      validators,
      { headers: ws.headers }
    );

    const byHandle = new Map(
      summary.rows.map((r) => [r.normalizedHandle, r])
    );

    // Non-inference & precedence verification
    assert.strictEqual(byHandle.get("sent_date")?.detectedOutreachStatus, "sent");
    assert.strictEqual(byHandle.get("sent_date")?.outreachDetectionState, "detected");

    assert.strictEqual(byHandle.get("seen_only")?.detectedOutreachStatus, "seen");
    assert.strictEqual(byHandle.get("replied_only")?.detectedOutreachStatus, "replied");
    assert.strictEqual(byHandle.get("interested_only")?.detectedOutreachStatus, "interested");
    assert.strictEqual(byHandle.get("collab_creator")?.detectedOutreachStatus, "collaborating");
    assert.strictEqual(byHandle.get("followup_creator")?.detectedOutreachStatus, "follow_up_needed");

    // Blank defaults safely without claiming detected status
    assert.strictEqual(byHandle.get("blank_creator")?.detectedOutreachStatus, "not_contacted");
    assert.strictEqual(byHandle.get("blank_creator")?.outreachDetectionState, "no_status_info");

    // Explicit No maps to not_contacted as detected
    assert.strictEqual(byHandle.get("neg_creator")?.detectedOutreachStatus, "not_contacted");
    assert.strictEqual(byHandle.get("neg_creator")?.outreachDetectionState, "detected");

    // Ambiguous / conflicting rows trigger manual review without guessing
    assert.strictEqual(byHandle.get("arb_creator")?.outreachDetectionState, "review_required");
    assert.strictEqual(byHandle.get("conflict_creator")?.outreachDetectionState, "review_required");
    assert.strictEqual(byHandle.get("contradict_creator")?.outreachDetectionState, "review_required");
    assert.strictEqual(summary.manualReviewCount, 3);
    assert.strictEqual(summary.noOutreachStatusCount, 1);

    // Manual override resolves review_required rows explicitly
    const conflictRow = byHandle.get("conflict_creator");
    const overridden = evaluateImportRows(
      ws.rows,
      mapping,
      TARGET_BRAND_ID,
      new Map(),
      new Set(),
      validators,
      {
        headers: ws.headers,
        manualStatusOverrides: new Map([[conflictRow.rowNumber, "not_interested"]]),
      }
    );
    const resolvedConflict = overridden.summary.rows.find(
      (r) => r.normalizedHandle === "conflict_creator"
    );
    assert.strictEqual(resolvedConflict?.outreachDetectionState, "manual_override");
    assert.strictEqual(resolvedConflict?.detectedOutreachStatus, "not_interested");
    assert.strictEqual(overridden.summary.manualReviewCount, 2);
  });

  it("enforces forward-only outreach progression, blocks downgrades and blank resets, and keeps re-imports idempotent", () => {
    // Direct progression helper matrix
    assert.strictEqual(canProgressOutreachStatus("not_contacted", "sent"), true);
    assert.strictEqual(canProgressOutreachStatus("sent", "seen"), true);
    assert.strictEqual(canProgressOutreachStatus("seen", "follow_up_needed"), true);
    assert.strictEqual(canProgressOutreachStatus("seen", "replied"), true);
    assert.strictEqual(canProgressOutreachStatus("replied", "interested"), true);
    assert.strictEqual(canProgressOutreachStatus("interested", "collaborating"), true);

    // Equal & downgrades must be rejected
    assert.strictEqual(canProgressOutreachStatus("sent", "sent"), false);
    assert.strictEqual(canProgressOutreachStatus("interested", "sent"), false);
    assert.strictEqual(canProgressOutreachStatus("collaborating", "interested"), false);
    assert.strictEqual(canProgressOutreachStatus("replied", "follow_up_needed"), false);
    assert.strictEqual(canProgressOutreachStatus("interested", "not_interested"), false);

    const mapping = {
      name: "A",
      handle: "B",
      profileUrl: null,
      niche: null,
      location: null,
      email: null,
      followerCount: null,
      avgLikes: null,
      avgComments: null,
      engagementRate: null,
      metricsSource: null,
      generalNotes: null,
      internalNotes: null,
      fitScore: null,
      outreachStatus: "C",
      outreachSent: "D",
      outreachSeen: null,
      outreachReplied: null,
      outreachInterested: null,
      outreachNotInterested: null,
      outreachFollowUp: null,
      outreachCollaborating: null,
    };

    const rows = [
      // Existing not_contacted -> Sent (should upgrade)
      { rowNumber: 2, cells: { A: "Advance", B: "@advance_creator", C: "", D: "Yes" } },
      // Existing collaborating -> Sent (must NOT downgrade)
      { rowNumber: 3, cells: { A: "NoDowngrade", B: "@downgrade_creator", C: "sent", D: "Yes" } },
      // Existing replied -> blank cell (must NOT reset to not_contacted)
      { rowNumber: 4, cells: { A: "BlankSafe", B: "@blank_existing", C: "", D: "" } },
      // Existing sent -> sent (idempotent re-import: no update needed)
      { rowNumber: 5, cells: { A: "SameStatus", B: "@same_status", C: "sent", D: "" } },
    ];

    const existingHandles = new Map([
      ["advance_creator", "inf-adv"],
      ["downgrade_creator", "inf-down"],
      ["blank_existing", "inf-blank"],
      ["same_status", "inf-same"],
    ]);
    const existingBrandLinks = new Set(["inf-adv", "inf-down", "inf-blank", "inf-same"]);
    const existingOutreach = new Map([
      ["inf-adv", "not_contacted"],
      ["inf-down", "collaborating"],
      ["inf-blank", "replied"],
      ["inf-same", "sent"],
    ]);

    const { summary } = evaluateImportRows(
      rows,
      mapping,
      TARGET_BRAND_ID,
      existingHandles,
      existingBrandLinks,
      validators,
      {
        headers: [
          { key: "A", columnLetter: "A", label: "Name" },
          { key: "B", columnLetter: "B", label: "Handle" },
          { key: "C", columnLetter: "C", label: "Outreach Status" },
          { key: "D", columnLetter: "D", label: "DM Sent" },
        ],
        existingOutreachByInfluencerId: existingOutreach,
      }
    );

    const byHandle = new Map(summary.rows.map((r) => [r.normalizedHandle, r]));
    assert.strictEqual(summary.existingStatusUpdateCount, 1);
    assert.strictEqual(byHandle.get("advance_creator")?.willUpdateExistingStatus, true);
    assert.strictEqual(byHandle.get("downgrade_creator")?.willUpdateExistingStatus, false);
    assert.strictEqual(byHandle.get("blank_existing")?.willUpdateExistingStatus, false);
    assert.strictEqual(byHandle.get("same_status")?.willUpdateExistingStatus, false);
  });
});
