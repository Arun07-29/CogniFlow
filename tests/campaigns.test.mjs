import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  validateBrandProfilePayload,
  validateCampaignPayload,
} from "../lib/campaign-validation.ts";

describe("Campaign & brand profile validation", () => {
  const validBrandId = "11111111-1111-4111-8111-111111111111";

  it("validates canonical campaign inputs and normalizes nullable fields", () => {
    const res = validateCampaignPayload({
      brandId: validBrandId,
      name: "  Festive Velvet Launch  ",
      description: "  Reels + Story launch push  ",
      status: "active",
      budget: "12,500.50",
      startDate: "2026-12-01",
      endDate: "2026-12-31",
    });

    assert.strictEqual(res.ok, true);
    if (res.ok) {
      assert.strictEqual(res.data.name, "Festive Velvet Launch");
      assert.strictEqual(res.data.description, "Reels + Story launch push");
      assert.strictEqual(res.data.status, "active");
      assert.strictEqual(res.data.budget, 12500.5);
      assert.strictEqual(res.data.startDate, "2026-12-01");
      assert.strictEqual(res.data.endDate, "2026-12-31");
    }
  });

  it("rejects negative budgets, invalid statuses, and end dates earlier than start dates", () => {
    const negBudget = validateCampaignPayload({
      brandId: validBrandId,
      name: "Test",
      status: "draft",
      budget: "-100",
    });
    assert.strictEqual(negBudget.ok, false);

    const badStatus = validateCampaignPayload({
      brandId: validBrandId,
      name: "Test",
      status: "unknown",
    });
    assert.strictEqual(badStatus.ok, false);

    const badDates = validateCampaignPayload({
      brandId: validBrandId,
      name: "Test",
      status: "draft",
      startDate: "2026-12-15",
      endDate: "2026-12-01",
    });
    assert.strictEqual(badDates.ok, false);
  });

  it("validates brand profile URL, voice guidelines, and collaboration terms", () => {
    const badUrl = validateBrandProfilePayload({
      websiteUrl: "javascript:alert(1)",
    });
    assert.strictEqual(badUrl.ok, false);

    const valid = validateBrandProfilePayload({
      industry: "Fashion & Beauty",
      websiteUrl: "https://laglamor.example.com",
      voiceGuidelines: "Warm, editorial tone.",
      collaborationTerms: "Product gifting + paid reel.",
    });
    assert.strictEqual(valid.ok, true);
  });
});

describe("Production bundle integrity", () => {
  it("contains zero imports of lib/mock-data in app or components directories", () => {
    const roots = ["app", "components"].map((dir) =>
      path.resolve(process.cwd(), dir)
    );
    const matches = [];

    function walk(dirPath) {
      for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
        const full = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          const content = fs.readFileSync(full, "utf8");
          if (content.includes("mock-data") || content.includes("MOCK_")) {
            matches.push(full);
          }
        }
      }
    }

    roots.forEach(walk);
    assert.deepStrictEqual(matches, []);
  });
});
