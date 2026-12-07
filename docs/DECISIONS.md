# Architectural & Technical Decision Records (ADR) — CogniFlow

This document captures the architectural decisions made during the evolution of CogniFlow, including context, alternatives considered, tradeoffs, and superseded directions.

---

## Index of Decisions

- **ADR 001**: Next.js App Router with React Server Components (RSC) — *Accepted*
- **ADR 002**: Tenant Isolation via Shared Database and Row-Level Security (RLS) — *Accepted*
- **ADR 003**: Three-Tier Hierarchy (Org -> Brand -> Campaign) — *Superseded by ADR 012*
- **ADR 004**: UI Component Architecture — shadcn/ui & Tailwind CSS v4 — *Accepted*
- **ADR 005**: Mock Data Decoupling in Phase 0 — *Accepted*
- **ADR 006**: Platform Scope — Instagram-Only MVP — *Accepted*
- **ADR 007**: Influencer Discovery — Manual Entry and Spreadsheet Import Only — *Accepted*
- **ADR 008**: Outreach Dispatch — Manual Human Sending via Instagram App — *Accepted*
- **ADR 009**: Outreach Tracking — User-Controlled Manual Status Progression — *Accepted*
- **ADR 010**: AI Role — Personalized Message Drafting with Human Review Gate — *Accepted*
- **ADR 011**: Data Model — Central Influencer Master with Brand-Specific Relationships (`brand_influencers`) — *Accepted*
- **ADR 012**: Optional Campaigns Architecture — *Accepted (Supersedes ADR 003)*
- **ADR 013**: Cross-Brand Relational Integrity via Multi-Part Composite Foreign Keys — *Accepted*
- **ADR 014**: Safe Column-Specific Composite Foreign Key Deletion (`ON DELETE SET NULL (col)`) — *Accepted*
- **ADR 015**: Organization-Scoped Administrator Authorization & Trusted Provisioning — *Accepted*
- **ADR 016**: Database-Level Audit Logging & Status Anti-Tampering — *Accepted*
- **ADR 017**: Strict Outreach Message Lifecycle & Sent Immutability — *Accepted*
- **ADR 018**: AI Generation Precondition — Baseline Outreach Record Foundation in Phase 2 — *Accepted*
- **ADR 019**: Single Administrator + Public Read-Only Showcase for MVP; Multi-User Authentication Deferred — *Accepted*
- **ADR 020**: Immutable AI Generation History & Comprehensive Foreign-Key Indexing — *Accepted*

---

## ADR 001: Next.js App Router with React Server Components (RSC)
- **Status**: Accepted
- **Context**: Need a full-stack, scalable framework for a modern multi-tenant SaaS that provides optimal rendering speed, SEO capabilities for landing pages, and clean server-side data fetching.
- **Decision**: Adopt Next.js 16 with App Router and React 19.
- **Consequences**:
  - Components are Server Components by default, minimizing client-side JavaScript bundles.
  - Interactive components require explicit `"use client"` directives.
  - Layout nesting enables persistent navigation shells without unmounting child trees.

---

## ADR 002: Tenant Isolation via Shared Database and Row-Level Security (RLS)
- **Status**: Accepted
- **Context**: Evaluating multi-tenancy models: Database-per-tenant vs. Schema-per-tenant vs. Shared-database with Row-Level Security (RLS).
- **Decision**: Implement shared PostgreSQL database with Supabase Row-Level Security (RLS) and cross-tenant composite foreign keys `(id, organization_id)`.
- **Consequences**:
  - Highly cost-effective and operationally simple to manage, migrate, and scale.
  - All SQL queries automatically enforce `organization_id` checks at the database kernel level.
  - Composite foreign keys guarantee that child entities (outreach, messages, brand relationships) cannot reference parents from a different tenant.
  - Eliminates connection pool exhaustion associated with database-per-tenant architectures.

---

## ADR 003: Hierarchical Workspace Structure (Org -> Brand -> Campaign)
- **Status**: **SUPERSEDED** by ADR 012
- **Context**: Initial Phase 0 thought required every outreach task to belong to a campaign.
- **Problem**: In real agency workflows, influencer relationships are ongoing, and initial outreach often occurs before or outside of a discrete marketing campaign. Making campaigns mandatory created unnecessary administrative friction.
- **Superseded By**: ADR 012 (Optional Campaigns Architecture).

---

## ADR 004: UI Component Architecture — shadcn/ui & Tailwind CSS v4
- **Status**: Accepted
- **Context**: Need a flexible, accessible, enterprise-grade design system without heavy vendor lock-in or opinionated CSS abstractions.
- **Decision**: Utilize Tailwind CSS v4 paired with shadcn/ui primitives.
- **Consequences**:
  - Component source code resides directly inside `components/ui`, giving the team complete control over styling and accessibility.
  - Native OKLCH semantic tokens ensure theme consistency and dark mode compatibility.
  - No massive third-party UI bundle overhead.

---

## ADR 005: Mock Data Decoupling in Phase 0
- **Status**: Accepted
- **Context**: Phase 0 focused purely on project scaffolding, documentation, and the responsive UI shell without backend database dependencies.
- **Decision**: Isolate all mock entities in `lib/mock-data.ts` using strict TypeScript interfaces from `types/index.ts`.
- **Consequences**:
  - Prevents hardcoding mock values inside UI components.
  - Swapping mock data for Supabase database clients requires zero refactoring of UI component layout code.

---

## ADR 006: Platform Scope — Instagram-Only MVP
- **Status**: Accepted
- **Context**: Influencer outreach occurs across Instagram, YouTube, TikTok, and LinkedIn. Building multi-platform data models, scraping adapters, and varied outreach copy formats simultaneously introduces excessive complexity for an MVP.
- **Decision**: Focus exclusively on **Instagram** for the initial MVP.
- **Consequences**:
  - Creator data model is streamlined around Instagram handles, profile URLs, and Instagram engagement metrics (followers, avg likes, avg comments).
  - Post-MVP roadmap will evaluate YouTube and TikTok once the core CRM workflow is proven.

---

## ADR 007: Influencer Discovery — Manual Entry and Spreadsheet Import Only
- **Status**: Accepted
- **Context**: Evaluating how creator profiles enter the CRM: automated discovery scrapers, third-party data APIs, or manual entry.
- **Decision**: Restrict influencer discovery strictly to **manual profile entry** (URL/handle input) and **spreadsheet file imports** (CSV/XLSX).
- **Consequences**:
  - Completely eliminates the risk of Instagram IP bans, proxy expenses, and anti-scraping litigation.
  - Seamlessly supports the agency's existing curated dataset (LA GLAMOR 50-creator workbook).
  - Third-party discovery APIs can be evaluated in future phases as optional add-ons without altering the internal CRM architecture.

---

## ADR 008: Outreach Dispatch — Manual Human Sending via Instagram App
- **Status**: Accepted
- **Context**: Evaluating whether to automate Instagram Direct Message (DM) sending via unofficial automation libraries or official Meta Graph APIs.
- **Decision**: **No automated message dispatch in the MVP.** The user copies the approved personalized message to their clipboard and sends it manually from their personal/agency Instagram account.
- **Consequences**:
  - 100% compliant with Meta Terms of Service; zero account suspension risk for the agency.
  - Preserves personal sender trust and genuine creator interactions.
  - Avoids premature, complex Meta Tech Provider verification and App Review requirements.

---

## ADR 009: Outreach Tracking — User-Controlled Manual Status Progression
- **Status**: Accepted
- **Context**: Evaluating how outreach states (Sent, Seen, Replied, Interested, etc.) are tracked.
- **Decision**: **All status transitions are manually recorded by the human user** after inspecting their Instagram inbox.
- **Consequences**:
  - No webhook listeners, fake polling, or fragile inbox scraping required.
  - System captures who updated the status (`status_updated_by`) and timestamp (`status_updated_at`), providing a reliable human-governed audit trail.
  - Accurate operational reporting without phantom or assumed state changes.

---

## ADR 010: AI Role — Personalized Message Drafting with Human Review Gate
- **Status**: Accepted
- **Context**: Defining the exact operational boundary of Generative AI in the outreach lifecycle.
- **Decision**: AI acts strictly as a **drafting assistant**. Generated copy must be reviewed, edited, and explicitly approved by a human before it can be marked ready or copied for sending.
- **Consequences**:
  - Message state is split into auditable tiers: `ai_generations` (raw model output), `outreach_messages` (human-approved draft), and `sent_copy` (actual text dispatched).
  - Eliminates "hallucinated promises" or incorrect brand voice dispatches.
  - Provides full traceability of prompt versions and model performance.

---

## ADR 011: Data Model — Central Influencer Master with Brand-Specific Relationships (`brand_influencers`)
- **Status**: Accepted
- **Context**: The agency manages multiple brands (LA GLAMOR, Nukh, Rinks). Many creators are relevant to more than one brand. If influencers were scoped directly to a single brand, the agency would have to maintain redundant, conflicting creator master records.
- **Decision**: Influencers belong to the top-level **Organization (Agency)**. Creator evaluation, fit scores (1–100), fit rationale, and private notes belong to a junction entity: **`brand_influencers`**.
- **Consequences**:
  - Master creator information (handle, follower tier, contact info) is entered once and shared across the agency.
  - Each brand workspace maintains its own isolated relationship status and collaboration history.
  - Prevents accidental duplicate pitches to the same creator across different brands.

---

## ADR 012: Optional Campaigns Architecture (Supersedes ADR 003)
- **Status**: Accepted
- **Context**: Re-evaluating the role of campaigns based on actual agency operational habits.
- **Decision**: **Campaigns are strictly optional grouping containers.** Outreach records link directly between a brand and a creator via `brand_influencer_id`, with an optional `campaign_id UUID NULL`.
- **Consequences**:
  - Users can immediately add a creator, generate a pitch, and track outreach without the overhead of creating a campaign first.
  - Campaigns remain available for dedicated seasonal pushes (e.g. "Summer Collection 2025") and aggregate reporting, but are never a prerequisite for communication.

---

## ADR 013: Cross-Brand Relational Integrity via Multi-Part Composite Foreign Keys
- **Status**: Accepted
- **Context**: Relying purely on application-level checks to ensure that an outreach record matches its brand, creator, and campaign relationships can lead to silent data corruption or cross-brand contamination if a bug occurs in an API endpoint or Server Action.
- **Decision**: Enforce relational integrity at the PostgreSQL kernel level using multi-column composite unique constraints and foreign keys:
  - `brand_influencers` carries `UNIQUE(id, organization_id, brand_id, influencer_id)`.
  - `outreach_records` enforces `FOREIGN KEY (brand_influencer_id, organization_id, brand_id, influencer_id) REFERENCES brand_influencers(id, organization_id, brand_id, influencer_id)`.
  - `campaigns` carries `UNIQUE(id, organization_id, brand_id)`.
  - `outreach_records` enforces `FOREIGN KEY (campaign_id, organization_id, brand_id) REFERENCES campaigns(id, organization_id, brand_id)`.
  - `ai_generations` references `outreach_records` via `(outreach_record_id, organization_id, brand_id, influencer_id)`.
  - `outreach_messages` references `ai_generations` via `(ai_generation_id, organization_id, outreach_record_id)`.
- **Consequences**:
  - It is mathematically impossible for an outreach record to claim Brand A while pointing to a `brand_influencer` or `campaign` belonging to Brand B.
  - Guaranteed database consistency even during bulk migrations or direct database operations.

---

## ADR 014: Safe Column-Specific Composite Foreign Key Deletion (`ON DELETE SET NULL (col)`)
- **Status**: Accepted
- **Context**: In composite foreign keys containing `organization_id` (such as `(campaign_id, organization_id, brand_id)`), legacy PostgreSQL `ON DELETE SET NULL` attempts to nullify all composite columns, throwing runtime errors because `organization_id` and `brand_id` are `NOT NULL`.
- **Decision**: Adopt PostgreSQL 15+ column-specific SET NULL syntax:
  `ON DELETE SET NULL (campaign_id)` and `ON DELETE SET NULL (ai_generation_id)`.
- **Consequences**:
  - Deleting an optional campaign safely nullifies `outreach_records.campaign_id` while leaving the outreach record and brand association intact.
  - Eliminates constraint violation errors on campaign deletion without requiring application-side cascading logic.

---

## ADR 015: Organization-Scoped Administrator Authorization & Trusted Provisioning
- **Status**: Accepted
- **Context**: The MVP requires single-administrator operation, but global `is_admin()` checks and publicly callable bootstrap RPCs create cross-tenant ambiguity and privilege escalation vectors.
- **Decision**:
  - Replace global `is_admin()` with organization-scoped `public.is_org_admin(organization_id)`.
  - Eliminate client-side `INSERT`, `UPDATE`, and `DELETE` access on `organization_members`.
  - Replace publicly callable bootstrap RPC with a documented trusted administrative SQL Editor provisioning workflow after disabling public signup in Supabase Auth.
  - Enforce **strictly one administrator at the database engine level** via `CREATE UNIQUE INDEX uq_one_admin_per_organization ON public.organization_members (organization_id) WHERE role = 'admin'`.
  - The provisioning script additionally checks whether another administrator is already bound to the organization and aborts if a different user ID exists. Reruns for the same administrator are idempotent.
  - Explicitly revoke all table privileges from `anon` and `PUBLIC`.
  - Keep `organization_id` on all tables to ensure forward-compatibility with future multi-tenant SaaS expansion.
- **Consequences**:
  - Every private row check validates access specifically against the row's `organization_id`.
  - No attack surface exists for unauthorized callers to execute organization provisioning or member self-assignment.
  - Second administrator creation is strictly blocked.

---

## ADR 016: Database-Level Audit Logging & Status Anti-Tampering
- **Status**: Accepted
- **Context**: Frontend-generated audit logs can be bypassed, fail silently on network issues, or be falsified by client-supplied actor IDs and timestamps.
- **Decision**:
  - Attach a `BEFORE UPDATE` trigger on `outreach_records` (`enforce_outreach_status_actor`):
    - Rejects unauthenticated status updates (`auth.uid() IS NULL`).
    - When status changes, forces `status_updated_at = clock_timestamp()` and `status_updated_by = auth.uid()`.
    - When status does not change, reverts any client attempt to modify status timestamps or actor IDs.
  - Attach an `AFTER UPDATE OF status` trigger to `outreach_records` that automatically writes old and new status values into `audit_logs` via `SECURITY DEFINER`.
  - Revoke direct `INSERT`, `UPDATE`, and `DELETE` on `audit_logs` from application roles (`authenticated`, `anon`, `PUBLIC`).
- **Consequences**:
  - All status transitions are audited regardless of whether they originate from the web UI, an API route, or a batch script.
  - Anti-spoofing and anti-tampering are enforced at the database kernel level.
  - Historical audit trail is completely immutable.

---

## ADR 017: Strict Outreach Message Lifecycle & Sent Immutability
- **Status**: Accepted
- **Context**: Influencer outreach involves initial pitches followed by sequential follow-ups. Overwriting previous drafts destroys the audit history of what copy was actually sent to a creator. Furthermore, messages must strictly adhere to the approval workflow.
- **Decision**:
  - Structure `outreach_messages` with `message_type` (`initial_outreach`, `follow_up`) and `UNIQUE(outreach_record_id, sequence_number)`.
  - Deploy `validate_outreach_message_lifecycle_trigger`:
    - Newly inserted messages must have `status = 'draft'`; direct INSERT with `approved` or `sent` status is rejected.
    - Initial draft creation rejects client-supplied approval and sending metadata.
    - Locks message identity and relationship fields on UPDATE: `id`, `organization_id`, `outreach_record_id`, `ai_generation_id`, `message_type`, and `sequence_number` are strictly immutable after creation.
    - On draft $\rightarrow$ approved: requires `auth.uid() IS NOT NULL`, directly assigns `approved_by = auth.uid()` and `approved_at = clock_timestamp()` (no client-supplied values or COALESCE).
    - On approved $\rightarrow$ sent: requires `auth.uid() IS NOT NULL`, directly assigns `sent_by = auth.uid()` and `sent_at = clock_timestamp()`.
    - Requires `sent_copy` to be non-null and non-empty after trimming whitespace.
    - Once approved, message `body`, `approved_at`, and `approved_by` cannot be modified.
    - Rejects every `UPDATE` and `DELETE` on already-sent messages.
- **Consequences**:
  - Full interaction history is permanently preserved.
  - Creating a follow-up pitch always creates a new record (`sequence_number = 2`) rather than modifying the original pitch.
  - Sent copy is guaranteed to match the exact approved text dispatched.

---

## ADR 018: AI Generation Precondition — Baseline Outreach Record Foundation in Phase 2
- **Status**: Accepted
- **Context**: The data model requires `ai_generations` to reference an `outreach_record_id`. If outreach records were deferred entirely to Phase 4, Phase 3 AI Message Studio would have no target foreign key to link drafts against.
- **Decision**: Adjust the implementation roadmap to initialize a baseline `outreach_records` row (status: `not_contacted`) during Phase 2 whenever a creator is associated with a brand in `brand_influencers`.
- **Consequences**:
  - AI Message Studio in Phase 3 can immediately link generated drafts to the baseline outreach record.
  - Phase 4 focuses cleanly on the full Kanban tracking interface, filters, and status transitions without requiring schema adjustments.

---

## ADR 019: Single Administrator + Public Read-Only Showcase for MVP; Multi-User Authentication Deferred
- **Status**: Accepted
- **Context**: The MVP is operated solely by the project owner, but teammates and stakeholders need visibility into outreach progress, brand creator totals, and milestones without logging in.
- **Decision**:
  - Private application is secured for a single authenticated administrator account via Supabase Auth.
  - Provide a separate public, read-only route at `/showcase`.
  - Public data access is served through a dedicated database function `public.get_public_showcase_data()` strictly resolving organization slug `cogniflow-agency` with zero fallback to other organizations. If uninitialized, a safe empty initialization payload is returned.
  - Campaign names, dates, creator names, handles, profile URLs, emails, notes, AI prompts, and message bodies are strictly excluded. Only aggregate progress totals are exposed.
  - Multi-user authentication, invitations, and team management are explicitly deferred to post-MVP commercial development.
- **Consequences**:
  - Teammates can view progress effortlessly without credential management.
  - Confidential creator data (emails, URLs, private notes, AI prompts) and internal campaign strategy names are never exposed to public visitors.
  - The development scope is focused purely on core CRM, AI drafting, and outreach tracking.

---

## ADR 020: Immutable AI Generation History & Comprehensive Foreign-Key Indexing
- **Status**: Accepted
- **Context**: AI generations (`ai_generations`) record prompts, model parameters, and raw outputs for audit and quality assurance. Allowing modifications or deletions would degrade prompt engineering provenance. Additionally, foreign key columns without indexes cause table scans on cascading parent deletions.
- **Decision**:
  - Revoke direct `UPDATE` and `DELETE` on `ai_generations` from all application roles (`authenticated`, `anon`, `PUBLIC`).
  - Deploy separate `SELECT` and `INSERT` RLS policies evaluated via `is_org_admin(organization_id)`.
  - Add composite indexes for all foreign key relationships without unique leading columns: `campaigns(brand_id, organization_id)`, `outreach_messages(ai_generation_id)`, `import_jobs(brand_id, organization_id)`, and `brand_influencers(organization_id)`.
- **Consequences**:
  - AI generation provenance is permanently tamper-proof.
  - Deleting campaigns or brands executes efficiently without table scans across child tables.
