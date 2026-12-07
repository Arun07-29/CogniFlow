# Product Requirements Document (PRD) — CogniFlow

**Document Version:** 3.0  
**Status:** Approved Final MVP Specification  
**Last Updated:** 2026-11-06  

---

## 1. Executive Summary

**CogniFlow** is an **Instagram-first influencer CRM with AI-assisted message personalization and human-driven outreach tracking**. It eliminates the fragmentation, manual overhead, and generic copy problems inherent in creator marketing workflows across multiple client brands.

Initially, CogniFlow operates under a **Single Administrator & Public Showcase model**:
- **Sole Operator & Administrator**: One authenticated administrator manages all creator profiles, imports, workspaces (**LA GLAMOR**, **Nukh**, **Rinks**), AI drafting, manual DM dispatch, and outreach tracking.
- **Public Read-Only Showcase (`/showcase`)**: Teammates and stakeholders can view real-time project progress, milestone completions, brand rosters, and pipeline metrics via a dedicated public view without needing an account.
- **Commercial SaaS Ready**: Architected with strict tenant-level isolation so it can expand into a full multi-user, multi-agency SaaS product post-MVP.

---

## 2. Core MVP Principles & Product Decisions

| Product Pillar | Confirmed MVP Decision | Operational Boundary |
| :--- | :--- | :--- |
| **Access Model** | **Single Admin + Public Read-Only Showcase** | 1 authenticated administrator account via Supabase Auth. Public visitors access curated, non-sensitive summary metrics at `/showcase`. Multi-user onboarding is deferred. |
| **Platform Scope** | **Instagram Only** | Focused exclusively on high-touch Instagram DM outreach workflows. YouTube and TikTok are deferred. |
| **Discovery** | **Manual Profile Entry & File Import Only** | Admin adds Instagram profiles manually or imports curated workbooks (e.g. LA GLAMOR 50-creator spreadsheet). **No scrapers, automated engines, or proxy networks.** |
| **Creator Architecture**| **Agency Master Roster + Brand Relationships** | Influencers exist at the agency level. Brand-specific fit scores (1–100), rationales, and notes belong in `brand_influencers`. |
| **Campaigns** | **Strictly Optional** | Outreach operates directly at the brand-creator level. Campaigns serve purely as optional grouping labels. |
| **AI Personalization** | **Draft Assistance Only** | LLMs generate personalized pitches referencing existing outreach records. **AI never contacts creators or sends DMs.** |
| **Message Sending** | **100% Manual Human Dispatch** | Admin reviews, edits, and approves drafts, copies the approved text to clipboard, and sends via personal/agency Instagram account. |
| **Outreach Tracking** | **100% Manual Status Progression** | Admin manually logs status transitions (Sent, Seen, Replied, Interested, etc.) after checking Instagram. **No inbox scraping or automated read receipts.** |
| **Tenant Isolation** | **Database-Enforced Multi-Tenancy** | Maintained via `organization_id`, hardened RLS, and composite cross-brand foreign keys. |

---

## 3. Product Access Model

```mermaid
flowchart TD
    subgraph Private Admin Experience ["Private Admin Portal (Authenticated via Supabase Auth)"]
        A["Single Administrator"] --> B["Creator Master CRUD & Workbook Imports"]
        A --> C["Brand Workspaces (LA GLAMOR, Nukh, Rinks)"]
        A --> D["AI Message Personalization Studio"]
        A --> E["Manual DM Copy & Outreach Pipeline Tracking"]
        A --> F["Admin Settings & Audit History"]
    end

    subgraph Public Showcase Experience ["Public Progress Showcase (/showcase - Read-Only)"]
        G["Teammates / Stakeholders (Unauthenticated)"] --> H["Overall Project Progress & Milestones"]
        G --> I["Brand-Wise Influencer Counts"]
        G --> J["Outreach Pipeline Aggregates (Drafts, Sent, Replied)"]
        G --> K["Campaign Summaries & Non-Sensitive Activity"]
    end
```

### 3.1. Administrator Account (Private)
- Full administrative authority:
  - Create, edit, and delete influencer master profiles.
  - Upload, validate, and commit Excel/CSV spreadsheet imports.
  - Switch and configure brand workspaces (**LA GLAMOR**, **Nukh**, **Rinks**).
  - Manage brand-influencer evaluations (fit scores, fit rationales, notes).
  - Generate, edit, and approve AI outreach drafts.
  - Confirm manual message dispatch and record exact sent snapshots.
  - Update outreach pipeline statuses and schedule follow-ups.
  - Manage optional campaigns and view audit trails.

### 3.2. Public Showcase (`/showcase` — Read-Only)
- Accessible to teammates and collaborators without credentials.
- **Allowed Display Data**:
  - Total influencers in roster.
  - Brand-wise creator breakdowns (LA GLAMOR, Nukh, Rinks).
  - Outreach pipeline stage counts (`Draft Ready`, `Sent`, `Seen`, `Replied`, `Interested`, `Collaborating`).
  - Active campaign summaries and completion milestones.
  - Recent non-sensitive activity timestamps.
- **Strictly Redacted / Protected Data**:
  - Personal contact info (emails, phone numbers).
  - Raw Instagram profile URLs / private creator notes.
  - Raw AI prompt inputs, system instructions, and unapproved message drafts.
  - Audit log actor details and admin configuration.

---

## 4. End-to-End User Journey (The MVP Workflow)

```mermaid
flowchart TD
    A["1. Admin Logs In (Supabase Auth)"] --> B["2. Select Brand Workspace (LA GLAMOR / Nukh / Rinks)"]
    B --> C["3. Add Creator (Manual Profile Entry or 50-Creator Workbook Import)"]
    C --> D["4. Set Brand Fit Score & Baseline Outreach Record Initialized"]
    D --> E["5. AI Message Studio Generates Personalized Draft"]
    E --> F["6. Admin Reviews, Edits & Approves Pitch"]
    F --> G["7. Admin Copies Text & Manually Sends via Instagram App"]
    G --> H["8. Admin Marks 'Sent' in CogniFlow (Exact Sent Snapshot Recorded)"]
    I["9. Teammates View Progress at /showcase (Aggregated Stats Updated)"]
    H --> J["10. Admin Manually Updates Status to 'Seen', 'Replied', 'Interested'"]
    J --> I
```

---

## 5. Functional Requirements (MVP Scope)

### 5.1. Brand Workspace & Account Management
- **Single Organization Container**: One top-level agency tenant with `organization_id` preserved on all business tables.
- **Brand Workspaces**: Discrete environments for **LA GLAMOR**, **Nukh**, and **Rinks**.
- **Brand Voice Profile**: Maintain brand tone guidelines, product highlights, target audience, and collaboration offer terms used as inputs for AI message generation.

### 5.2. Influencer CRM (Instagram Master Roster)
- **Manual Creator Addition**: Add creators via Instagram profile URL or handle.
- **Handle Normalization**: Automatically strip `@`, whitespace, and lowercase handles (`^[a-z0-9._]{1,30}$`).
- **Creator Profile Fields**:
  - Name and normalized handle.
  - Profile URL.
  - Niche / Category and Location.
  - Follower count, average likes, average comments (`BIGINT NULL`, non-negative).
  - Engagement rate (`NUMERIC(6,3) NULL`, between 0% and 100%).
  - Metric source (e.g. `'workbook_import'`, `'manual_entry'`) and verification date.
- **Brand-Influencer Relationships (`brand_influencers`)**:
  - Associates an agency creator with a specific brand workspace.
  - Stores brand-specific fit score (1–100), fit rationale, and internal notes.
  - Automatically initializes a baseline `outreach_records` entry in `not_contacted` status.
- **Spreadsheet Import (`import_jobs`)**:
  - Support the existing LA GLAMOR 50-creator workbook (CSV/XLSX).
  - Column mapping, duplicate detection, row validation, and error logging.

### 5.3. AI Message Studio & Human Approval Gate
- **Grounded Prompt Pipeline**: Formulates prompts using brand voice + verified creator facts + optional campaign context against the existing outreach record.
- **Multi-Attempt Message History (`outreach_messages`)**:
  - Categorized as `initial_outreach` or `follow_up` with sequential numbering (`sequence_number`).
  - Preserves full conversational history; historical sent messages are never overwritten.
- **Approval & Copy Controls**:
  - In-line editable message canvas.
  - "Approve Pitch" button (requires `approved_at` and `approved_by`).
  - "Copy to Clipboard" action for manual Instagram dispatch.
  - "Confirm Sent" action (requires `sent_at`, `sent_by`, and captures `sent_copy` snapshot).

### 5.4. Outreach Tracking Pipeline
- **Canonical 9-Status Pipeline**:
  1. `Not Contacted` — Initial state upon roster assignment.
  2. `Draft Ready` — AI pitch generated, pending review.
  3. `Sent` — Admin confirmed manual dispatch via Instagram.
  4. `Seen` — Admin observed Instagram "Seen" receipt.
  5. `Replied` — Creator responded on Instagram.
  6. `Interested` — Creator expressed positive collaboration intent.
  7. `Not Interested` — Creator declined collaboration.
  8. `Follow-up Needed` — Reminder triggered for non-responsive creator.
  9. `Collaborating` — Terms agreed; gifting/deliverables active.
- **Tamper-Proof Audit Logging**:
  - Status updates automatically capture `status_updated_at` and authenticated `status_updated_by`.
  - Database trigger records status transitions into `audit_logs`. Users cannot edit or delete audit logs.
- **Follow-Up System**: Set next follow-up dates and reminder notes.

### 5.5. Optional Campaigns Module
- **Campaign CRUD**: Create, view, update, and archive campaigns (name, description, dates, budget).
- **Optional Association**: Outreach records can optionally reference a campaign belonging to the same brand. Outreach operates completely with or without campaigns.

### 5.6. Public Progress Showcase (`/showcase`)
- **Public Route**: Accessible without authentication at `/showcase`.
- **Server-Side Data Delivery**: Powered by a dedicated, read-only server endpoint or view returning strictly whitelisted, aggregated metrics.
- **Showcase Metrics**:
  - Total influencers in agency catalog and per-brand counts.
  - Aggregated outreach pipeline counts (Drafts, Sent, Replied, Collaborating).
  - Active campaign summaries and completion status.
  - Non-sensitive milestone timeline.

---

## 6. Non-Functional Requirements & Security Boundaries

- **Single-Admin Authentication**: Supabase Auth secures all private routes and mutations. Public visitors have zero write access.
- **Kernel-Level Relational Integrity**: Composite foreign keys prevent cross-brand linking between brands, influencers, campaigns, and outreach records.
- **Safe Composite Deletion**: Uses PostgreSQL 15+ `ON DELETE SET NULL (col)` syntax to ensure nullable keys clear without nullifying non-nullable tenant or brand identifiers.
- **No Scraping Footprint**: Zero automated requests to Instagram servers. Zero Meta account suspension risk.
- **Secret Containment**: `SUPABASE_SERVICE_ROLE_KEY` and LLM provider keys remain strictly on the server. Never exposed to browser bundles.

---

## 7. Explicit Out-of-Scope Exclusions (Future Roadmap)

| Feature Category | Out-of-Scope MVP Item | Planned Post-MVP Phase |
| :--- | :--- | :--- |
| **Authentication** | Multi-user accounts, team invitations, 5-role RBAC, client portals | Post-MVP Commercial Phase |
| **Discovery** | Automated Instagram search, hashtag scraping, profile scraping | Post-MVP (via verified partner APIs) |
| **Messaging** | Automated Instagram DM sending, automated follow-up sequences | Post-MVP (subject to Meta Graph API permissions) |
| **Tracking** | Automated read receipts, webhook reply ingestion, inbox sync | Post-MVP |
| **Platforms** | YouTube, TikTok, Twitter/X, LinkedIn | Post-MVP Expansion |
| **Commercial SaaS** | Public sign-up, Stripe subscription billing, usage metering | Post-MVP Commercial Phase |
