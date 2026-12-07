import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isValidUuid,
  validateAndNormalizeHandle,
  validateBrandAssignmentInput,
  validateInfluencerPayload,
  validateInstagramProfileUrl,
} from "../lib/influencer-validation.ts";

describe("validateAndNormalizeHandle", () => {
  it("normalizes leading @ and mixed-case handles", () => {
    const res = validateAndNormalizeHandle("  @@Priya_Sharma.01 ");
    assert.deepStrictEqual(res, {
      ok: true,
      data: {
        normalizedHandle: "priya_sharma.01",
        displayHandle: "@priya_sharma.01",
      },
    });
  });

  it("extracts handle from an Instagram profile URL", () => {
    const res = validateAndNormalizeHandle("https://www.instagram.com/Rinks_Official/");
    assert.deepStrictEqual(res, {
      ok: true,
      data: {
        normalizedHandle: "rinks_official",
        displayHandle: "@rinks_official",
      },
    });
  });

  it("rejects empty, illegal-character, and >30-character handles", () => {
    assert.strictEqual(validateAndNormalizeHandle("").ok, false);
    assert.strictEqual(validateAndNormalizeHandle("@@@").ok, false);
    assert.strictEqual(validateAndNormalizeHandle("bad handle!").ok, false);
    assert.strictEqual(validateAndNormalizeHandle("a".repeat(31)).ok, false);
  });
});

describe("validateInstagramProfileUrl", () => {
  it("generates canonical HTTPS URL when omitted", () => {
    assert.deepStrictEqual(
      validateInstagramProfileUrl("", "priyasharma"),
      { ok: true, data: "https://instagram.com/priyasharma" }
    );
  });

  it("accepts HTTPS instagram.com and www.instagram.com URLs", () => {
    assert.strictEqual(
      validateInstagramProfileUrl("https://www.instagram.com/priyasharma/", "priyasharma").ok,
      true
    );
  });

  it("rejects HTTP, javascript:, and non-Instagram URLs", () => {
    assert.strictEqual(
      validateInstagramProfileUrl("http://instagram.com/priyasharma", "priyasharma").ok,
      false
    );
    assert.strictEqual(
      validateInstagramProfileUrl("javascript:alert(1)", "priyasharma").ok,
      false
    );
    assert.strictEqual(
      validateInstagramProfileUrl("https://evil-instagram.com/priyasharma", "priyasharma").ok,
      false
    );
  });
});

describe("validateInfluencerPayload", () => {
  it("accepts nullable metrics as null when blank", () => {
    const res = validateInfluencerPayload({
      name: "Priya Sharma",
      handle: "@PriyaSharma",
      followerCount: "",
      avgLikes: null,
      avgComments: undefined,
      engagementRate: "",
    });

    assert.strictEqual(res.ok, true);
    if (res.ok) {
      assert.strictEqual(res.data.normalizedHandle, "priyasharma");
      assert.strictEqual(res.data.followerCount, null);
      assert.strictEqual(res.data.avgLikes, null);
      assert.strictEqual(res.data.avgComments, null);
      assert.strictEqual(res.data.engagementRate, null);
      assert.strictEqual(res.data.profileUrl, "https://instagram.com/priyasharma");
    }
  });

  it("rejects negative counts, non-integer counts, and out-of-range engagement rates", () => {
    assert.strictEqual(
      validateInfluencerPayload({ name: "A", handle: "abc", followerCount: -5 }).ok,
      false
    );
    assert.strictEqual(
      validateInfluencerPayload({ name: "A", handle: "abc", avgLikes: "12.5" }).ok,
      false
    );
    assert.strictEqual(
      validateInfluencerPayload({ name: "A", handle: "abc", engagementRate: "105" }).ok,
      false
    );
    assert.strictEqual(
      validateInfluencerPayload({ name: "A", handle: "abc", email: "not-an-email" }).ok,
      false
    );
  });
});

describe("validateBrandAssignmentInput", () => {
  it("validates UUID, status, and fit score bounds (1-100)", () => {
    const validUuid = "d6d9d90f-f5e0-4c93-a8b7-acc0d868e5ef";
    assert.strictEqual(isValidUuid(validUuid), true);

    const okRes = validateBrandAssignmentInput({
      brandId: validUuid,
      status: "vetted",
      fitScore: "92",
      internalNotes: "Strong match",
    });
    assert.strictEqual(okRes.ok, true);

    assert.strictEqual(
      validateBrandAssignmentInput({ brandId: "bad-id" }).ok,
      false
    );
    assert.strictEqual(
      validateBrandAssignmentInput({ brandId: validUuid, fitScore: 0 }).ok,
      false
    );
    assert.strictEqual(
      validateBrandAssignmentInput({ brandId: validUuid, fitScore: 101 }).ok,
      false
    );
  });
});
