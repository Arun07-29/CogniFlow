import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  generateBrandSlug,
  validateCreateBrandPayload,
} from "../lib/campaign-validation.ts";
import {
  buildGroundedPrompts,
  sanitizeCustomMessage,
} from "../lib/ai/prompt-builder.ts";
import {
  aggregateShowcaseDailyProgress,
  filterShowcaseDailyProgressByBrand,
  normalizeShowcaseBrandDailyProgress,
  normalizeShowcaseDateWiseProgress,
} from "../lib/showcase-progress.ts";

const ROOT = process.cwd();

function readProjectFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Workspace expansion & brand creation validation", () => {
  it("generates valid internal slugs for Rundown Creative and Rundown Creative Community", () => {
    assert.strictEqual(
      generateBrandSlug("Rundown Creative"),
      "rundown-creative"
    );
    assert.strictEqual(
      generateBrandSlug("Rundown Creative Community"),
      "rundown-creative-community"
    );
    assert.match(generateBrandSlug("New Brand & Co!"), /^[a-z0-9-]+$/);
  });

  it("validates brand creation payloads cleanly", () => {
    const valid = validateCreateBrandPayload({
      name: "  Rundown Creative Community  ",
      industry: "  Creator Community  ",
      websiteUrl: "https://rundown.example.com",
    });
    assert.strictEqual(valid.ok, true);
    if (valid.ok) {
      assert.strictEqual(valid.data.name, "Rundown Creative Community");
      assert.strictEqual(valid.data.slug, "rundown-creative-community");
      assert.strictEqual(valid.data.industry, "Creator Community");
      assert.strictEqual(
        valid.data.websiteUrl,
        "https://rundown.example.com/"
      );
    }

    const missingName = validateCreateBrandPayload({ name: "   " });
    assert.strictEqual(missingName.ok, false);

    const badUrl = validateCreateBrandPayload({
      name: "Rundown Creative",
      websiteUrl: "javascript:alert(1)",
    });
    assert.strictEqual(badUrl.ok, false);
  });
});

describe("AI Studio custom reference message & PII redaction", () => {
  it("sanitizes, redacts PII, and incorporates custom reference DM into grounded prompts", () => {
    const checked = sanitizeCustomMessage(
      "Hey there! Loved your reel — reply to creator@example.com or +1 555-234-5678 for gifting."
    );
    assert.strictEqual(checked.ok, true);
    if (checked.ok) {
      assert.ok(checked.data?.includes("[redacted-email]"));
      assert.ok(checked.data?.includes("[redacted-phone]"));
      assert.ok(!checked.data?.includes("creator@example.com"));
    }

    const built = buildGroundedPrompts({
      brand: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Rundown Creative",
        slug: "rundown-creative",
        industry: "Creative Agency",
        websiteUrl: null,
        voiceGuidelines: "Warm, creative agency tone.",
        collaborationTerms: "Product gifting capsule.",
      },
      influencer: {
        id: "22222222-2222-4222-8222-222222222222",
        name: "Aisha Kapoor",
        handle: "@aishakapoor",
        normalizedHandle: "aishakapoor",
        niche: "Lifestyle",
        location: "Mumbai",
        followerCount: 45000,
        avgLikes: 1200,
        avgComments: 45,
        engagementRate: 3.1,
      },
      campaign: null,
      outreachRecordId: "33333333-3333-4333-8333-333333333333",
      outreachStatus: "not_contacted",
      priorMessages: [],
      messageType: "initial_outreach",
      tone: "friendly",
      additionalFocus: null,
      customMessage: checked.ok ? checked.data : null,
    });

    assert.ok(built.userPrompt.includes("USER-SUPPLIED CUSTOM REFERENCE MESSAGE"));
    assert.ok(built.userPrompt.includes("Hey there! Loved your reel"));
    assert.strictEqual(built.promptInputsSnapshot.has_custom_message, true);
  });

  it("rejects overly long custom reference messages", () => {
    const tooLong = sanitizeCustomMessage("x".repeat(2005));
    assert.strictEqual(tooLong.ok, false);
  });
});

describe("Showcase date-wise Instagram outreach aggregation", () => {
  it("separates uploaded influencers from actual completed outreach without counting imported not_contacted/draft_ready records", () => {
    const summary = aggregateShowcaseDailyProgress({
      influencers: [
        { id: "inf-1", createdAt: "2026-12-01T08:00:00Z" },
        { id: "inf-2", createdAt: "2026-12-01T14:30:00Z" },
        { id: "inf-3", createdAt: "2026-12-02T09:00:00Z" },
      ],
      outreachRecords: [
        // Imported / draft records must NEVER count as outreach completed
        {
          id: "rec-1",
          influencerId: "inf-1",
          status: "not_contacted",
        },
        {
          id: "rec-2",
          influencerId: "inf-2",
          status: "draft_ready",
        },
        // Record with manually sent message in outreach_messages (should NOT double count)
        {
          id: "rec-3",
          influencerId: "inf-3",
          status: "sent",
        },
        // Imported / manually marked contacted record without sent_message snapshot
        {
          id: "rec-4",
          influencerId: "inf-1",
          status: "replied",
        },
      ],
      outreachMessages: [
        // Draft message must NOT count as outreach completed
        {
          outreachRecordId: "rec-2",
          status: "draft",
          sentAt: null,
        },
        // Actual sent message on 2026-12-02
        {
          outreachRecordId: "rec-3",
          status: "sent",
          sentAt: "2026-12-02T11:05:00Z",
        },
      ],
    });

    assert.strictEqual(summary.totalAdded, 3);
    assert.strictEqual(summary.totalOutreachCompleted, 2);
    assert.deepStrictEqual(summary.rows, [
      { date: "2026-12-01", influencers_added: 2, outreach_completed: 1 },
      { date: "2026-12-02", influencers_added: 1, outreach_completed: 1 },
    ]);
  });

  it("groups same-day and cross-day outreach by influencer creation date without duplicate completion counts", () => {
    const summary = aggregateShowcaseDailyProgress({
      influencers: [
        { id: "same-day", createdAt: "2026-12-10T12:00:00Z" },
        { id: "next-day", createdAt: "2026-12-10T23:30:00Z" },
        { id: "utc-boundary", createdAt: "2026-12-11T00:30:00+02:00" },
        { id: "pending", createdAt: "2026-12-11T08:00:00Z" },
      ],
      outreachRecords: [
        { id: "same-day-record", influencerId: "same-day", status: "sent" },
        { id: "next-day-record", influencerId: "next-day", status: "sent" },
        { id: "pending-record", influencerId: "pending", status: "not_contacted" },
      ],
      outreachMessages: [
        {
          outreachRecordId: "same-day-record",
          status: "sent",
          sentAt: "2026-12-10T13:00:00Z",
        },
        {
          outreachRecordId: "next-day-record",
          status: "sent",
          sentAt: "2026-12-11T09:00:00Z",
        },
        {
          outreachRecordId: "next-day-record",
          status: "sent",
          sentAt: "2026-12-12T09:00:00Z",
        },
      ],
    });

    assert.deepStrictEqual(summary.rows, [
      { date: "2026-12-10", influencers_added: 3, outreach_completed: 2 },
      { date: "2026-12-11", influencers_added: 1, outreach_completed: 0 },
    ]);
    assert.strictEqual(summary.totalAdded, 4);
    assert.strictEqual(summary.totalOutreachCompleted, 2);
  });

  it("normalizes and sorts RPC date_wise_progress arrays safely", () => {
    const normalized = normalizeShowcaseDateWiseProgress([
      { date: "2026-12-05", influencers_added: 2, outreach_completed: 4 },
      { date: "2026-12-01", influencers_added: 10, outreach_completed: 0 },
      { date: "invalid", influencers_added: 5, outreach_completed: 5 },
    ]);

    assert.strictEqual(normalized.totalAdded, 12);
    assert.strictEqual(normalized.totalOutreachCompleted, 4);
    assert.deepStrictEqual(
      normalized.rows.map((r) => r.date),
      ["2026-12-01", "2026-12-05"]
    );
  });

  it("filters date-wise progress accurately by individual brand without mock data", () => {
    const overall = normalizeShowcaseDateWiseProgress([
      { date: "2026-12-01", influencers_added: 7, outreach_completed: 5 },
      { date: "2026-12-02", influencers_added: 2, outreach_completed: 1 },
    ]);
    const brandRows = normalizeShowcaseBrandDailyProgress([
      {
        brand_name: "LA GLAMOR",
        date: "2026-12-01",
        influencers_added: 3,
        outreach_completed: 2,
      },
      {
        brand_name: "Nukh",
        date: "2026-12-01",
        influencers_added: 2,
        outreach_completed: 1,
      },
      {
        brand_name: "Rinks",
        date: "2026-12-02",
        influencers_added: 2,
        outreach_completed: 1,
      },
      {
        brand_name: "Rundown Creative",
        date: "2026-12-01",
        influencers_added: 1,
        outreach_completed: 1,
      },
      {
        brand_name: "Rundown Creative Community",
        date: "2026-12-01",
        influencers_added: 1,
        outreach_completed: 1,
      },
    ]);

    const allFiltered = filterShowcaseDailyProgressByBrand(
      overall,
      brandRows,
      "all"
    );
    assert.strictEqual(allFiltered.totalAdded, 9);
    assert.strictEqual(allFiltered.totalOutreachCompleted, 6);

    const laGlamor = filterShowcaseDailyProgressByBrand(
      overall,
      brandRows,
      "LA GLAMOR"
    );
    assert.strictEqual(laGlamor.totalAdded, 3);
    assert.strictEqual(laGlamor.totalOutreachCompleted, 2);

    const rinks = filterShowcaseDailyProgressByBrand(overall, brandRows, "Rinks");
    assert.strictEqual(rinks.totalAdded, 2);
    assert.strictEqual(rinks.totalOutreachCompleted, 1);

    for (const brand of ["Rundown Creative", "Rundown Creative Community"]) {
      const brandSummary = filterShowcaseDailyProgressByBrand(
        overall,
        brandRows,
        brand
      );
      assert.strictEqual(brandSummary.totalAdded, 1);
      assert.strictEqual(brandSummary.totalOutreachCompleted, 1);
    }
  });

  it("uses influencers.created_at for overall and per-brand addition/completion dates in the database RPC", () => {
    const migration = readProjectFile(
      "supabase/migrations/20261211181900_showcase_progress_by_influencer_creation_date.sql"
    );
    assert.match(
      migration,
      /i\.created_at AT TIME ZONE 'UTC'\)::DATE AS activity_date/
    );
    assert.match(migration, /COUNT\(DISTINCT i\.id\)/);
    assert.match(migration, /date_wise_brand_progress/);
    assert.match(migration, /bi\.status = 'active'/);
    assert.ok(!migration.includes("status_updated_at"));
    assert.ok(!migration.includes("sent_at AT TIME ZONE"));
    assert.ok(!migration.includes("bi.created_at AT TIME ZONE"));
    assert.match(migration, /REVOKE ALL ON FUNCTION public\.get_public_showcase_data\(\) FROM anon/);
    assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.get_public_showcase_data\(\) TO anon, authenticated/);
  });
});

describe("UI refinement & privacy regression checks", () => {
  it("uses the transparent logo PNG without side CogniFlow text and removes v0.1 version labels", () => {
    assert.ok(fs.existsSync(path.join(ROOT, "public/cogniflow-logo.png")));
    assert.ok(fs.existsSync(path.join(ROOT, "app/icon.png")));

    const brandLogo = readProjectFile("components/layout/brand-logo.tsx");
    assert.ok(brandLogo.includes("/cogniflow-logo.png"));
    assert.ok(!brandLogo.includes(">CogniFlow<"));

    const sidebar = readProjectFile("components/layout/sidebar.tsx");
    const login = readProjectFile("app/login/page.tsx");
    assert.ok(!sidebar.includes("v0.1"));
    assert.ok(!login.includes("v0.1"));
  });

  it("restricts Find Creator search strictly to Influencers and removes it from Topbar", () => {
    const topbar = readProjectFile("components/layout/topbar.tsx");
    const roster = readProjectFile(
      "app/(dashboard)/influencers/influencers-roster-client.tsx"
    );
    assert.ok(!/find creator/i.test(topbar));
    assert.ok(/find creator/i.test(roster));
  });

  it("removes provisioning badge, slugs, and guidelines blocks from Brands page and includes Add Brand", () => {
    const brandsPage = readProjectFile("app/(dashboard)/brands/page.tsx");
    assert.ok(!brandsPage.includes("Provisioned via Admin SQL"));
    assert.ok(!brandsPage.includes("Slug:"));
    assert.ok(!brandsPage.includes("Voice Guidelines"));
    assert.ok(!brandsPage.includes("Collaboration Terms"));
    assert.ok(!brandsPage.includes("Switch active client workspaces"));
    assert.ok(brandsPage.includes("CreateBrandModal"));
  });

  it("removes Campaign Performance and AI Studio card from Dashboard client", () => {
    const dashboard = readProjectFile(
      "app/(dashboard)/dashboard/dashboard-client.tsx"
    );
    assert.ok(!dashboard.includes("CampaignSummary"));
    assert.ok(!dashboard.includes("AI Message Personalization Studio"));
  });

  it("abstracts AI provider details and removes Outreach Drafts & Approval from AI Studio UI", () => {
    const aiStudio = readProjectFile(
      "app/(dashboard)/ai-studio/ai-studio-client.tsx"
    );
    assert.ok(!aiStudio.includes("Outreach Drafts & Approval"));
    assert.ok(!aiStudio.includes("ai_generations"));
    assert.ok(!aiStudio.includes("GEMINI_API_KEY"));
    assert.ok(!aiStudio.includes("GROQ_API_KEY"));
    assert.ok(!aiStudio.includes("Google Gemini"));
    assert.ok(!aiStudio.includes("Ollama"));
    assert.ok(aiStudio.includes("Custom Reference Message"));
  });

  it("removes Milestones & Public Progress Showcase badge and applies dark borders, Approached Creators, and highlighted headings on Showcase", () => {
    const showcase = readProjectFile("app/showcase/page.tsx");
    const directory = readProjectFile("app/showcase/influencer-directory.tsx");
    const dateWise = readProjectFile("app/showcase/date-wise-progress-card.tsx");

    assert.ok(!showcase.includes("Platform Engineering Milestones"));
    assert.ok(!showcase.includes("Public Progress Showcase"));
    assert.ok(!/\bslug:\s*\{/i.test(showcase));
    assert.ok(!showcase.includes("Associated Creators"));
    assert.ok(showcase.includes("Approached Creators"));
    assert.ok(showcase.includes("border-black"));
    assert.ok(showcase.includes("Manual Outreach"));
    assert.ok(showcase.includes("Live Distribution"));
    assert.ok(showcase.includes("DateWiseProgressCard"));
    assert.ok(directory.includes("Public Influencer Directories"));
    assert.ok(dateWise.includes("Date-Wise Instagram Outreach Progress"));
    assert.ok(!dateWise.includes("Chronological log of influencers uploaded"));
    assert.ok(!directory.includes("Explore public roster creators"));
    assert.ok(dateWise.includes("p-0 gap-0 ring-0"));
    assert.ok(directory.includes("p-0 gap-0 ring-0"));

    const migrationSql = readProjectFile(
      "supabase/migrations/20261209000000_rundown_brands_and_showcase_daily_progress.sql"
    );
    const seedSql = readProjectFile("supabase/seed_admin_provisioning.sql");
    assert.ok(migrationSql.includes("Skincare & Beauty"));
    assert.ok(migrationSql.includes("Footwear"));
    assert.ok(seedSql.includes("Skincare & Beauty"));
    assert.ok(seedSql.includes("Footwear"));
  });
});
