# Multi-Phase Implementation Plan — CogniFlow

**Document Version:** 4.2  
**Status:** Approved Final Implementation Roadmap  
**Last Updated:** 2026-11-06  

---

## 1. Locked Product & Architectural Scope

1. **Access Model**: Single authenticated administrator account via Supabase Auth + Public read-only progress showcase at `/showcase`. Multi-user RBAC is deferred post-MVP.
2. **Influencer Discovery**: Manual entry (URL/handle) and spreadsheet file import only. No automated scrapers or proxy engines.
3. **Platform Scope**: Instagram only for the initial MVP.
4. **Campaigns**: Strictly optional. Influencers and outreach function completely without requiring a campaign.
5. **Outreach Tracking**: Manually updated by the sole administrator after inspecting Instagram.
6. **AI Role**: Generates personalized message drafts referencing an existing outreach record; never contacts creators or sends DMs.
7. **Sending**: Administrator manually copies approved pitches and sends them via personal/agency Instagram account.
8. **Status Updates**: Administrator manually logs Sent, Seen, Replied, Interested, Not Interested, Follow-up Needed, and Collaborating.
9. **Initial Agency**: One agency organization managing LA GLAMOR, Nukh, and Rinks.
10. **Future Direction**: Commercial multi-tenant SaaS.

---

## 2. Phase-by-Phase Roadmap

### Phase 0: Project Initialization & Interactive UI Shell
**Status:** **COMPLETED** (Verified with strict TypeScript, lint, and production builds)

- [x] Next.js 16 (App Router), React 19, TypeScript strict mode, Tailwind CSS v4, and shadcn/ui foundation.
- [x] Initial design system and semantic OKLCH theme tokens.
- [x] Comprehensive documentation files aligned with final MVP decisions:
  - `docs/PRD.md`
  - `docs/ARCHITECTURE.md`
  - `docs/DATABASE_SCHEMA.md`
  - `docs/IMPLEMENTATION_PLAN.md`
  - `docs/DECISIONS.md`
- [x] Decoupled TypeScript interfaces and mock data layer (`types/index.ts`, `lib/mock-data.ts`).
- [x] Responsive layout architecture:
  - Application sidebar with logo and route indicators.
  - Top navigation bar with search and workspace status badges.
  - Interactive Brand Workspace Selector featuring **LA GLAMOR**, **Nukh**, and **Rinks**.
- [x] Dashboard landing page with KPI cards, welcome banner, recent activity feed, and active campaigns summary.
- [x] Fully rendered placeholder views for all platform modules:
  - `/brands`
  - `/influencers`
  - `/campaigns`
  - `/ai-studio`
  - `/outreach`
  - `/settings`
- [x] Quality gates passed: `npx tsc --noEmit` (0 errors), `npm run lint` (0 warnings/errors), `npx next build` (8 static pages generated).

---

### Phase 1: Supabase Foundation & Single-Administrator Setup
**Goal:** Establish a secure Supabase PostgreSQL backend with single-administrator authentication, organization-scoped authorization, trusted provisioning, private route protection, and public showcase data access.

1. **Supabase Project Provisioning**: Set up local and cloud Supabase environments; configure environment variables in `.env.local` (never committed). Disable public signup in Supabase Auth.
2. **Database Migration Script**: Apply the complete 11-table migration from `docs/DATABASE_SCHEMA.md`:
   - `organizations`, `organization_members`, `brands`, `influencers`, `brand_influencers`, `campaigns`, `outreach_records`, `ai_generations`, `outreach_messages`, `import_jobs`, `audit_logs`.
   - Uses native `gen_random_uuid()` (no `uuid-ossp` extension).
3. **Cross-Brand Integrity & Constraints**:
   - Enforce composite foreign keys linking `outreach_records` to `brand_influencers` and `campaigns`.
   - Verify column-specific `ON DELETE SET NULL (campaign_id)` and `(ai_generation_id)`.
   - Apply handle format regex, non-negative metrics, and budget check constraints.
4. **Automated Audit & Message Lifecycle Triggers**:
   - Deploy `enforce_outreach_status_actor_trigger` (rejects unauthenticated requests, forces `status_updated_by = auth.uid()` and `clock_timestamp()` on genuine status changes, and prevents client tampering when status is unchanged).
   - Deploy `audit_outreach_status_trigger` (automatically logs status transitions to `audit_logs`).
   - Deploy `validate_outreach_message_lifecycle_trigger` (enforces initial `draft` status, rejects client metadata on insert, locks message identity and relationship fields on UPDATE, assigns `auth.uid()` and `clock_timestamp()` directly on draft $\rightarrow$ approved and approved $\rightarrow$ sent, requires non-empty trimmed `sent_copy`, locks approved copy and metadata, and rejects sent message updates/deletions).
5. **Organization-Scoped RLS Policies & Privilege Enforcement**:
   - Deploy `is_org_admin(org_id)` helper function with `SET search_path = '';`.
   - Enforce RLS on all private tables evaluating `public.is_org_admin(organization_id)`.
   - Revoke all table privileges from `anon` and `PUBLIC`.
   - Revoke direct `INSERT`, `UPDATE`, and `DELETE` on `organization_members` and `audit_logs` from application roles.
   - Enforce immutable history on `ai_generations`: separate `SELECT` and `INSERT` RLS policies; revoke `UPDATE` and `DELETE` from application roles.
6. **Trusted Single-Administrator Provisioning**:
   - Create administrator account in Supabase Auth with public signup disabled.
   - Database enforces strictly one administrator via partial unique index `uq_one_admin_per_organization ON organization_members(organization_id) WHERE role = 'admin'`.
   - Execute the trusted SQL Editor provisioning script: verifies that no different administrator is already assigned to the agency organization (raising an exception if so), binds the administrator membership idempotently, and seeds the three brand workspaces (**LA GLAMOR**, **Nukh**, **Rinks**).
7. **Public Showcase Data Access Foundation**:
   - Deploy `get_public_showcase_data()` strictly resolving organization slug `cogniflow-agency` with zero fallback to other organizations.
   - Return safe empty initialization payload if unprovisioned.
   - Output aggregate progress metrics only (total creator counts, brand roster sizes, pipeline aggregates, and campaign counts), redacting campaign names, dates, creator handles, and pitch copy.
   - Verify that anonymous callers can execute this function but have zero direct access to underlying tables.
8. **Private Route Protection**:
   - Configure Next.js middleware to redirect unauthenticated requests on `/(dashboard)/*` to the admin login page.

**Exit Criteria:** The administrator can authenticate and access the private admin portal, unauthorized visitors are redirected, and `/showcase` query returns aggregated metrics without exposing private tables.

---

### Phase 2: Creator CRM, Workbook Import & Baseline Outreach Foundation
**Goal:** Deliver a functional creator directory supporting manual entry, the LA GLAMOR 50-creator workbook, and establish the **minimal outreach-record foundation required by AI Message Studio**.

1. **Influencer Master CRUD**: Build form and server actions to add/edit Instagram creators (name, handle, profile URL, niche, location).
2. **Handle Normalization**: Ensure all handles are automatically lowercased and stripped of `@` on save; enforce uniqueness per organization via `normalized_handle`.
3. **Engagement Metrics Storage**: Support nullable follower count, average likes, average comments, engagement rate, metric source, and verification date.
4. **Brand-Influencer Relationships (`brand_influencers`)**:
   - Associate an agency creator with a brand workspace.
   - Assign a fit score (1–100), record fit rationale, and save internal notes.
5. **Minimal Outreach Foundation (`outreach_records` initialization)**:
   - *Roadmap Alignment*: When a creator is linked to a brand in `brand_influencers`, initialize a baseline `outreach_records` row in `not_contacted` status.
   - This provides the stable database foreign key that Phase 3 AI Message Studio needs to link pitch drafts.
6. **Spreadsheet Import Pipeline (`import_jobs`)**:
   - Parse CSV/XLSX files on the server (calibrated for the LA GLAMOR 50-creator workbook).
   - Column mapping, preview screen, row validation, duplicate detection, and error logging.
   - Idempotent re-import support (updating metadata without duplicating rows).
7. **Roster Search & Filters**: Filter creators stored in CogniFlow by niche, follower tier, engagement rate, and brand fit score.

**Exit Criteria:** The 50 LA GLAMOR creators can be imported cleanly, searched, edited, and associated with brands. Each relationship has an initialized baseline outreach record ready for AI drafting.

---

### Phase 3: AI Message Studio & Human Approval Gate
**Goal:** Generate high-converting, personalized Instagram outreach drafts linked to existing outreach records, with multi-attempt message history.

1. **Brand Voice Guidelines**: UI in brand settings to configure brand tone, audience personas, product highlights, and default collaboration terms.
2. **Server-Side AI Provider Adapter**: Integrate Anthropic Claude / OpenAI via Next.js Server Actions using server-side API keys.
3. **Grounded Prompt Pipeline**:
   - Formulate prompts using brand voice + verified creator facts + optional campaign context.
   - Target the existing baseline `outreach_records` row created in Phase 2.
   - If creator facts are missing, generate conservative drafts without fabricating details.
4. **Draft Provenance Logging (`ai_generations`)**: Store model name, prompt version, input snapshot, and raw output for every generation.
5. **Multi-Attempt Outreach Message History (`outreach_messages`)**:
   - Support `initial_outreach` and `follow_up` messages with sequential numbering (`sequence_number`).
   - In-line editable message canvas.
   - Regenerate button with tone adjustments (Casual, Professional, Commercial).
   - "Approve Pitch" action (marks message as `approved` with timestamp and user ID).
   - "Copy Pitch" button to copy text directly to clipboard for manual Instagram sending.
   - *Never overwrite previous sent messages when composing a follow-up.*
   - Clear warning: *CogniFlow never sends messages automatically.*

**Exit Criteria:** The administrator can select a creator from the roster, generate an initial or follow-up draft linked to the creator's outreach record, edit it, approve it, copy it to clipboard, and view past approved/sent messages.

---

### Phase 4: Full Outreach Tracking Pipeline & Optional Campaigns
**Goal:** Provide the full Kanban pipeline interface, manual status controls, audit timeline, and optional campaigns.

1. **Canonical 9-Status Pipeline Kanban & Table**:
   - `Not Contacted`
   - `Draft Ready`
   - `Sent`
   - `Seen`
   - `Replied`
   - `Interested`
   - `Not Interested`
   - `Follow-up Needed`
   - `Collaborating`
2. **Manual Status Transition Controls**:
   - User dropdown to advance or change outreach status.
   - Explicit "Confirm Sent" action that records sent timestamp, user ID, and an exact snapshot of the sent text (`sent_copy`) on `outreach_messages`.
   - Update `status_updated_by` and `status_updated_at` on `outreach_records`.
3. **Database Audit Trigger Verification**:
   - Verify that `audit_outreach_status_trigger` automatically logs old/new status transitions into `audit_logs`.
   - Build UI to display the audit timeline for an outreach record.
4. **Follow-Up System**: Set next follow-up dates and reminder notes for unresponsive creators.
5. **Optional Campaigns Module**:
   - Create and manage campaigns (name, budget, dates, deliverables).
   - Filter outreach pipeline by campaign when desired, while keeping unassigned outreach fully accessible.
   - Enforce that assigning a campaign to an outreach record requires the campaign to belong to the same brand.

**Exit Criteria:** A creator can progress through the full outreach lifecycle with manual status updates, an immutable audit trail of who updated each record, multi-round follow-up message history, and zero campaign dependencies.

---

### Phase 5: Dashboard, Public Showcase & Deployment
**Goal:** Transition from mock figures to real CRM metrics, deliver the public progress showcase, and deploy to production.

1. **Live Admin Dashboard Metrics**: Connect overview cards to real database queries (Total Roster, Drafts Ready, Pitches Sent, Replies, Follow-ups Due Today).
2. **Public Showcase Page (`/showcase`)**:
   - Build public, unauthenticated route at `/showcase`.
   - Server-render showcase data from `public.get_public_showcase_data()`.
   - Display project progress, brand breakdowns (LA GLAMOR, Nukh, Rinks), pipeline stage counts, campaign summaries, and completed milestones.
   - Ensure zero private creator data (emails, URLs, notes) is exposed.
3. **Empty States & Loading Skeletons**: Implement accessible loading states and empty roster screens across admin and showcase views.
4. **Production Deployment**: Deploy to Vercel with secure production environment variables (Supabase URL, Anon Key, Service Role Key, AI Key).
5. **Comprehensive Security Testing**: Execute and verify the 16 security test scenarios across admin authentication, public showcase data filtering, and cross-brand integrity.

**Exit Criteria:** The agency team actively uses CogniFlow for daily influencer outreach management, teammates view progress via `/showcase`, and all security test cases pass.

---

## 3. Explicitly Deferred Post-MVP Features

- **Multi-User Authentication**: Team member invites, role management, client portals.
- **Third-Party Discovery APIs**: Evaluating external creator discovery databases.
- **Official Meta Graph API Messaging**: Only after formal Meta Tech Provider approval and strict compliance review.
- **Multi-Platform Support**: YouTube, TikTok, LinkedIn creator CRM.
- **Commercial SaaS Features**: Public self-service registration, Stripe billing tiers, and usage limits.
