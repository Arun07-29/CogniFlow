import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { chunkArray, filterInfluencerRoster } from "../lib/influencer-filters.ts";

const ORG_ID = "11111111-1111-1111-1111-111111111111";
const LA_GLAMOR_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const NUKH_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const RINKS_ID = "cccccccc-cccc-cccc-cccc-cccccccccccc";

function makeCreator(overrides = {}) {
  return {
    id: "creator-1",
    organizationId: ORG_ID,
    name: "Creator One",
    handle: "@creator_one",
    normalizedHandle: "creator_one",
    profileUrl: "https://instagram.com/creator_one",
    niche: "Beauty",
    location: "Mumbai",
    email: null,
    followerCount: 75000,
    avgLikes: 2500,
    avgComments: 120,
    engagementRate: 3.4,
    metricsSource: null,
    metricsVerifiedAt: null,
    metricsNotes: null,
    generalNotes: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    brandLinks: [],
    ...overrides,
  };
}

const SAMPLE_ROSTER = [
  makeCreator({
    id: "inf-glamor-only",
    name: "Ananya Verma",
    handle: "@ananyabeauty",
    normalizedHandle: "ananyabeauty",
    niche: "Fashion & Beauty",
    followerCount: 120000,
    brandLinks: [
      {
        id: "bi-1",
        brandId: LA_GLAMOR_ID,
        brandName: "LA GLAMOR",
        brandSlug: "la-glamor",
        status: "active",
        fitScore: 90,
        fitRationale: null,
        internalNotes: null,
        outreachRecordId: "or-1",
        outreachStatus: "not_contacted",
      },
    ],
  }),
  makeCreator({
    id: "inf-nukh-and-glamor",
    name: "Rohan Kapoor",
    handle: "@rohanfoods",
    normalizedHandle: "rohanfoods",
    niche: "Food & Lifestyle",
    followerCount: 35000,
    brandLinks: [
      {
        id: "bi-2",
        brandId: LA_GLAMOR_ID,
        brandName: "LA GLAMOR",
        brandSlug: "la-glamor",
        status: "active",
        fitScore: 70,
        fitRationale: null,
        internalNotes: null,
        outreachRecordId: "or-2",
        outreachStatus: "not_contacted",
      },
      {
        id: "bi-3",
        brandId: NUKH_ID,
        brandName: "Nukh",
        brandSlug: "nukh",
        status: "vetted",
        fitScore: 95,
        fitRationale: null,
        internalNotes: null,
        outreachRecordId: "or-3",
        outreachStatus: "not_contacted",
      },
    ],
  }),
  makeCreator({
    id: "inf-rinks-only",
    name: "Kabir Singh",
    handle: "@kabirfit",
    normalizedHandle: "kabirfit",
    niche: "Sports & Fitness",
    followerCount: 310000,
    brandLinks: [
      {
        id: "bi-4",
        brandId: RINKS_ID,
        brandName: "Rinks",
        brandSlug: "rinks",
        status: "active",
        fitScore: 88,
        fitRationale: null,
        internalNotes: null,
        outreachRecordId: "or-4",
        outreachStatus: "draft_ready",
      },
    ],
  }),
  makeCreator({
    id: "inf-nukh-archived",
    name: "Meera Archived",
    handle: "@meera_archived",
    normalizedHandle: "meera_archived",
    niche: "Food & Lifestyle",
    followerCount: null,
    brandLinks: [
      {
        id: "bi-5",
        brandId: NUKH_ID,
        brandName: "Nukh",
        brandSlug: "nukh",
        status: "archived",
        fitScore: 60,
        fitRationale: null,
        internalNotes: null,
        outreachRecordId: "or-5",
        outreachStatus: "not_contacted",
      },
    ],
  }),
  makeCreator({
    id: "inf-unassigned",
    name: "Tara Catalog",
    handle: "@tara_catalog",
    normalizedHandle: "tara_catalog",
    niche: "Lifestyle",
    followerCount: 40000,
    brandLinks: [],
  }),
];

describe("filterInfluencerRoster", () => {
  it("shows only LA GLAMOR creators when LA GLAMOR is selected", () => {
    const res = filterInfluencerRoster(SAMPLE_ROSTER, {
      scopeMode: "brand",
      brandId: LA_GLAMOR_ID,
    });
    assert.deepStrictEqual(
      res.map((r) => r.id),
      ["inf-glamor-only", "inf-nukh-and-glamor"]
    );
  });

  it("shows only active/non-archived Nukh creators when Nukh is selected", () => {
    const res = filterInfluencerRoster(SAMPLE_ROSTER, {
      scopeMode: "brand",
      brandId: NUKH_ID,
    });
    assert.deepStrictEqual(
      res.map((r) => r.id),
      ["inf-nukh-and-glamor"]
    );
  });

  it("includes archived brand links only when includeArchivedLinks is true", () => {
    const res = filterInfluencerRoster(SAMPLE_ROSTER, {
      scopeMode: "brand",
      brandId: NUKH_ID,
      includeArchivedLinks: true,
    });
    assert.deepStrictEqual(
      res.map((r) => r.id),
      ["inf-nukh-and-glamor", "inf-nukh-archived"]
    );
  });

  it("shows only Rinks creators when Rinks is selected", () => {
    const res = filterInfluencerRoster(SAMPLE_ROSTER, {
      scopeMode: "brand",
      brandId: RINKS_ID,
    });
    assert.deepStrictEqual(
      res.map((r) => r.id),
      ["inf-rinks-only"]
    );
  });

  it("shows the complete organization catalog under All Influencers scope", () => {
    const res = filterInfluencerRoster(SAMPLE_ROSTER, {
      scopeMode: "all",
      brandId: LA_GLAMOR_ID,
    });
    assert.strictEqual(res.length, 5);
  });

  it("filters Unassigned Only within All Influencers scope (treating archived-only as unassigned)", () => {
    const res = filterInfluencerRoster(SAMPLE_ROSTER, {
      scopeMode: "all",
      brandId: null,
      unassignedOnly: true,
    });
    assert.deepStrictEqual(
      res.map((r) => r.id),
      ["inf-nukh-archived", "inf-unassigned"]
    );
  });

  it("preserves search, niche, and follower tier filters within brand scope", () => {
    const byQuery = filterInfluencerRoster(SAMPLE_ROSTER, {
      scopeMode: "brand",
      brandId: LA_GLAMOR_ID,
      searchQuery: "@ananya",
    });
    assert.deepStrictEqual(
      byQuery.map((r) => r.id),
      ["inf-glamor-only"]
    );

    const byTier = filterInfluencerRoster(SAMPLE_ROSTER, {
      scopeMode: "brand",
      brandId: LA_GLAMOR_ID,
      followerTier: "micro",
    });
    assert.deepStrictEqual(
      byTier.map((r) => r.id),
      ["inf-nukh-and-glamor"]
    );
  });
});

describe("chunkArray", () => {
  it("splits UUID arrays into bounded batches", () => {
    const chunks = chunkArray(["1", "2", "3", "4", "5"], 2);
    assert.deepStrictEqual(chunks, [["1", "2"], ["3", "4"], ["5"]]);
  });
});
