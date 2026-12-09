import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CANONICAL_OUTREACH_STATUSES,
  computeOutreachStageCounts,
  filterAndSortOutreachRecords,
  isCanonicalOutreachStatus,
  validateDeleteOutreachInput,
  validateFollowUpDate,
  validateMessageBody,
  validateMessageLifecycleAction,
} from "../lib/outreach-validation.ts";

const ORG_ID = "11111111-1111-1111-1111-111111111111";
const LA_GLAMOR_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const NUKH_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const RINKS_ID = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const CAMP_1 = "dddddddd-dddd-dddd-dddd-dddddddddddd";

function makeRecord(overrides = {}) {
  return {
    id: "or-1",
    organizationId: ORG_ID,
    brandId: LA_GLAMOR_ID,
    brandName: "LA GLAMOR",
    brandSlug: "la-glamor",
    influencerId: "inf-1",
    influencerName: "Ananya Verma",
    influencerHandle: "@ananya",
    influencerNormalizedHandle: "ananya",
    influencerProfileUrl: "https://instagram.com/ananya",
    influencerNiche: "Beauty",
    followerCount: 95000,
    brandInfluencerId: "bi-1",
    brandInfluencerStatus: "active",
    fitScore: 90,
    campaignId: null,
    campaignName: null,
    status: "not_contacted",
    statusUpdatedAt: "2026-12-01T10:00:00.000Z",
    statusUpdatedBy: "user-1",
    nextFollowUpDate: null,
    notes: null,
    createdAt: "2026-12-01T09:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    messageCount: 0,
    draftCount: 0,
    approvedCount: 0,
    sentCount: 0,
    latestMessageStatus: null,
    latestMessageType: null,
    latestMessageSentAt: null,
    ...overrides,
  };
}

describe("Outreach enum & field validation", () => {
  it("accepts only the 9 canonical v4.2 outreach_status enum values", () => {
    assert.strictEqual(CANONICAL_OUTREACH_STATUSES.length, 9);
    for (const st of CANONICAL_OUTREACH_STATUSES) {
      assert.strictEqual(isCanonicalOutreachStatus(st), true);
    }
    assert.strictEqual(isCanonicalOutreachStatus("pending"), false);
    assert.strictEqual(isCanonicalOutreachStatus("opened"), false);
    assert.strictEqual(isCanonicalOutreachStatus("declined"), false);
    assert.strictEqual(isCanonicalOutreachStatus("invalid_status"), false);
  });

  it("validates follow-up dates strictly in YYYY-MM-DD format", () => {
    assert.deepStrictEqual(validateFollowUpDate(""), { ok: true, data: null });
    assert.deepStrictEqual(validateFollowUpDate("2026-12-15"), {
      ok: true,
      data: "2026-12-15",
    });
    assert.strictEqual(validateFollowUpDate("2026-02-30").ok, false);
    assert.strictEqual(validateFollowUpDate("12/15/2026").ok, false);
  });

  it("rejects blank message bodies and enforces trimmed non-empty text", () => {
    assert.strictEqual(validateMessageBody("   \n ").ok, false);
    assert.deepStrictEqual(validateMessageBody("  Hello creator! "), {
      ok: true,
      data: "Hello creator!",
    });
  });
});

describe("validateMessageLifecycleAction", () => {
  it("enforces draft -> approved -> sent and sent immutability", () => {
    // draft permissions
    assert.strictEqual(validateMessageLifecycleAction("draft", "edit_draft").ok, true);
    assert.strictEqual(validateMessageLifecycleAction("draft", "approve").ok, true);
    assert.strictEqual(validateMessageLifecycleAction("draft", "delete_draft").ok, true);
    assert.strictEqual(validateMessageLifecycleAction("draft", "mark_sent").ok, false);

    // approved permissions (content locked; must record sent separately)
    assert.strictEqual(validateMessageLifecycleAction("approved", "edit_draft").ok, false);
    assert.strictEqual(validateMessageLifecycleAction("approved", "approve").ok, false);
    assert.strictEqual(validateMessageLifecycleAction("approved", "delete_draft").ok, false);
    assert.strictEqual(validateMessageLifecycleAction("approved", "mark_sent").ok, true);

    // sent immutability
    assert.strictEqual(validateMessageLifecycleAction("sent", "edit_draft").ok, false);
    assert.strictEqual(validateMessageLifecycleAction("sent", "approve").ok, false);
    assert.strictEqual(validateMessageLifecycleAction("sent", "mark_sent").ok, false);
    assert.strictEqual(validateMessageLifecycleAction("sent", "delete_draft").ok, false);
  });
});

describe("filterAndSortOutreachRecords", () => {
  const RECORDS = [
    makeRecord({
      id: "or-glamor",
      brandId: LA_GLAMOR_ID,
      brandName: "LA GLAMOR",
      influencerName: "Zoya Khan",
      status: "draft_ready",
      statusUpdatedAt: "2026-12-03T12:00:00.000Z",
      nextFollowUpDate: "2026-12-10",
    }),
    makeRecord({
      id: "or-nukh",
      brandId: NUKH_ID,
      brandName: "Nukh",
      influencerName: "Aarav Food",
      influencerHandle: "@aaravfood",
      influencerNormalizedHandle: "aaravfood",
      status: "sent",
      statusUpdatedAt: "2026-12-04T12:00:00.000Z",
      nextFollowUpDate: "2026-12-02",
      campaignId: CAMP_1,
      campaignName: "Winter Tasting",
    }),
    makeRecord({
      id: "or-rinks-archived",
      brandId: RINKS_ID,
      brandName: "Rinks",
      influencerName: "Archived Creator",
      brandInfluencerStatus: "archived",
      status: "not_contacted",
    }),
  ];

  it("scopes to the selected brand workspace and excludes archived links by default", () => {
    const nukhOnly = filterAndSortOutreachRecords(RECORDS, {
      scopeMode: "brand",
      brandId: NUKH_ID,
    });
    assert.deepStrictEqual(
      nukhOnly.map((r) => r.id),
      ["or-nukh"]
    );

    const allActive = filterAndSortOutreachRecords(RECORDS, {
      scopeMode: "all",
      brandId: null,
    });
    assert.deepStrictEqual(
      allActive.map((r) => r.id),
      ["or-nukh", "or-glamor"]
    );
  });

  it("filters by status, campaign, overdue follow-up, and sorts correctly", () => {
    const overdue = filterAndSortOutreachRecords(RECORDS, {
      scopeMode: "all",
      brandId: null,
      followUpFilter: "overdue",
      todayIsoDate: "2026-12-05",
    });
    assert.deepStrictEqual(
      overdue.map((r) => r.id),
      ["or-nukh"]
    );

    const byName = filterAndSortOutreachRecords(RECORDS, {
      scopeMode: "all",
      brandId: null,
      sortBy: "name_asc",
    });
    assert.deepStrictEqual(
      byName.map((r) => r.influencerName),
      ["Aarav Food", "Zoya Khan"]
    );

    const counts = computeOutreachStageCounts(RECORDS);
    assert.strictEqual(counts.draft_ready, 1);
    assert.strictEqual(counts.sent, 1);
    assert.strictEqual(counts.not_contacted, 1);
  });
});

describe("validateDeleteOutreachInput", () => {
  it("validates single/selected, brand-scoped, and all-records deletion inputs", () => {
    const selectedOk = validateDeleteOutreachInput({
      scope: "selected",
      recordIds: [LA_GLAMOR_ID, LA_GLAMOR_ID],
    });
    assert.strictEqual(selectedOk.ok, true);
    if (selectedOk.ok) {
      assert.deepStrictEqual(selectedOk.data.recordIds, [LA_GLAMOR_ID]);
    }

    const selectedEmpty = validateDeleteOutreachInput({
      scope: "selected",
      recordIds: [],
    });
    assert.strictEqual(selectedEmpty.ok, false);

    const selectedBadUuid = validateDeleteOutreachInput({
      scope: "selected",
      recordIds: ["not-a-uuid"],
    });
    assert.strictEqual(selectedBadUuid.ok, false);

    const brandMissing = validateDeleteOutreachInput({
      scope: "brand",
      brandId: "",
    });
    assert.strictEqual(brandMissing.ok, false);

    const brandOk = validateDeleteOutreachInput({
      scope: "brand",
      brandId: NUKH_ID,
    });
    assert.strictEqual(brandOk.ok, true);

    const allOk = validateDeleteOutreachInput({ scope: "all" });
    assert.strictEqual(allOk.ok, true);
    if (allOk.ok) {
      assert.strictEqual(allOk.data.scope, "all");
    }
  });
});
