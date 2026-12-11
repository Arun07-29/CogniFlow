import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  SHOWCASE_PIPELINE_STATUSES,
  computeBrandPipelineCounts,
  filterShowcaseOutreachItems,
  formatShowcaseShortDate,
  normalizeShowcaseOutreachItems,
} from "../lib/showcase-distribution.ts";

const ROOT = process.cwd();

function readProjectFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Showcase DD MMM YYYY date formatting", () => {
  it("formats ISO timestamps and date strings as DD MMM YYYY in UTC", () => {
    assert.strictEqual(
      formatShowcaseShortDate("2026-12-11T09:30:00Z"),
      "11 Dec 2026"
    );
    assert.strictEqual(formatShowcaseShortDate("2026-01-05"), "05 Jan 2026");
    assert.strictEqual(formatShowcaseShortDate(null), null);
    assert.strictEqual(formatShowcaseShortDate(""), null);
    assert.strictEqual(formatShowcaseShortDate("not-a-date"), null);
  });
});

describe("Showcase Live Distribution brand-wise counts and drill-down", () => {
  const sampleItems = normalizeShowcaseOutreachItems([
    {
      id: "rec-1",
      brand_name: "LA GLAMOR",
      influencer_name: "Aisha Kapoor",
      handle: "@aishakapoor",
      profile_url: "https://instagram.com/aishakapoor",
      status: "interested",
      status_date: "2026-12-08T10:00:00Z",
      date_source: "audit_log",
    },
    {
      id: "rec-2",
      brand_name: "Nukh",
      influencer_name: "Rohan Verma",
      handle: "@rohanverma",
      profile_url: "https://instagram.com/rohanverma",
      status: "sent",
      status_date: "2026-12-09T14:20:00Z",
      date_source: "sent_at",
    },
    {
      id: "rec-3",
      brand_name: "Rinks",
      influencer_name: "Meera Nair",
      handle: "@meeranair",
      profile_url: "https://instagram.com/meeranair",
      status: "collaborating",
      status_date: "2026-12-10T08:15:00Z",
      date_source: "audit_log",
    },
    {
      id: "rec-4",
      brand_name: "LA GLAMOR",
      influencer_name: "Sana Ali",
      handle: "@sanaali",
      profile_url: "https://instagram.com/sanaali",
      status: "interested",
      status_date: "2026-12-10T11:00:00Z",
      date_source: "status_updated_at",
    },
    {
      // Duplicate ID must be deduplicated
      id: "rec-4",
      brand_name: "LA GLAMOR",
      influencer_name: "Sana Ali",
      handle: "@sanaali",
      profile_url: "https://instagram.com/sanaali",
      status: "interested",
      status_date: "2026-12-10T11:00:00Z",
      date_source: "status_updated_at",
    },
  ]);

  it("preserves all 9 canonical categories without adding non-existent ones", () => {
    assert.strictEqual(SHOWCASE_PIPELINE_STATUSES.length, 9);
    const keys = SHOWCASE_PIPELINE_STATUSES.map((s) => s.key);
    assert.deepStrictEqual(keys, [
      "not_contacted",
      "draft_ready",
      "sent",
      "seen",
      "replied",
      "interested",
      "not_interested",
      "follow_up_needed",
      "collaborating",
    ]);
  });

  it("computes exact counts for All Brands and individual brands without cross-brand leakage", () => {
    const allCounts = computeBrandPipelineCounts(sampleItems, {}, "all");
    assert.strictEqual(allCounts.interested, 2);
    assert.strictEqual(allCounts.sent, 1);
    assert.strictEqual(allCounts.collaborating, 1);
    assert.strictEqual(allCounts.not_contacted, 0);

    const laGlamorCounts = computeBrandPipelineCounts(
      sampleItems,
      {},
      "LA GLAMOR"
    );
    assert.strictEqual(laGlamorCounts.interested, 2);
    assert.strictEqual(laGlamorCounts.sent, 0);
    assert.strictEqual(laGlamorCounts.collaborating, 0);

    const nukhCounts = computeBrandPipelineCounts(sampleItems, {}, "Nukh");
    assert.strictEqual(nukhCounts.sent, 1);
    assert.strictEqual(nukhCounts.interested, 0);

    const rinksCounts = computeBrandPipelineCounts(sampleItems, {}, "Rinks");
    assert.strictEqual(rinksCounts.collaborating, 1);
    assert.strictEqual(rinksCounts.sent, 0);
  });

  it("filters matching influencers accurately per brand and category, sorted newest first", () => {
    const laInterested = filterShowcaseOutreachItems(
      sampleItems,
      "LA GLAMOR",
      "interested"
    );
    assert.strictEqual(laInterested.length, 2);
    assert.strictEqual(laInterested[0].influencer_name, "Sana Ali");
    assert.strictEqual(laInterested[1].influencer_name, "Aisha Kapoor");

    const nukhSent = filterShowcaseOutreachItems(sampleItems, "Nukh", "sent");
    assert.strictEqual(nukhSent.length, 1);
    assert.strictEqual(nukhSent[0].influencer_name, "Rohan Verma");
    assert.strictEqual(nukhSent[0].date_source, "sent_at");

    const rinksCollab = filterShowcaseOutreachItems(
      sampleItems,
      "Rinks",
      "collaborating"
    );
    assert.strictEqual(rinksCollab.length, 1);
    assert.strictEqual(rinksCollab[0].influencer_name, "Meera Nair");

    const empty = filterShowcaseOutreachItems(sampleItems, "Rinks", "sent");
    assert.strictEqual(empty.length, 0);
  });

  it("falls back to pipelineSummary for All Brands when outreachItems is empty", () => {
    const fallback = computeBrandPipelineCounts([], { sent: 5, interested: 2 }, "all");
    assert.strictEqual(fallback.sent, 5);
    assert.strictEqual(fallback.interested, 2);
    assert.strictEqual(fallback.collaborating, 0);
  });
});

describe("Showcase UI & RPC security regression checks", () => {
  it("fixes search input sizing/contrast and renders DD MMM YYYY addition dates", () => {
    const directory = readProjectFile("app/showcase/influencer-directory.tsx");
    assert.ok(directory.includes("md:w-72"));
    assert.ok(directory.includes("caret-black"));
    assert.ok(directory.includes("formatShowcaseShortDate"));
    assert.ok(directory.includes("added_at"));
  });

  it("makes all 9 Live Distribution category boxes clickable with a modal", () => {
    const card = readProjectFile("app/showcase/live-distribution-card.tsx");
    assert.ok(card.includes('role="dialog"'));
    assert.ok(card.includes("SHOWCASE_PIPELINE_STATUSES.map"));
    assert.ok(card.includes("Open Profile"));
    assert.ok(card.includes("Close"));
  });

  it("preserves SECURITY DEFINER, search_path, agency scope, and excludes private fields in migration", () => {
    const sql = readProjectFile(
      "supabase/migrations/20261211000000_showcase_enhancements.sql"
    );
    assert.ok(sql.includes("SECURITY DEFINER SET search_path = ''"));
    assert.ok(sql.includes("slug = 'cogniflow-agency'"));
    assert.ok(sql.includes("'added_at'"));
    assert.ok(sql.includes("'outreach_items'"));
    assert.ok(!sql.includes("internal_notes"));
    assert.ok(!sql.includes("sent_copy"));
    assert.ok(!sql.includes("i.email"));
  });
});
