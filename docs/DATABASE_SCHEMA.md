# Database Schema & Data Model Specification — CogniFlow

**Document Version:** 4.2  
**Database Engine:** PostgreSQL 15+ (Supabase)  
**Status:** Approved Final Security-Hardened Specification  
**Last Updated:** 2026-11-06  

---

## 1. Architectural Integrity & Access Model Overview

CogniFlow enforces **organization-scoped administrator authorization, strictly single-administrator trusted provisioning, no-fallback public showcase data security, cross-brand data integrity, hardened message lifecycle enforcement, immutable AI generation history, and automated database-level auditing** using PostgreSQL Row-Level Security (RLS), composite foreign keys, explicit role privileges, and hardened trigger functions.

### Key Architectural Tenets:

1. **Organization-Scoped Administrator Authorization**:
   - The private application is secured for the authenticated administrator.
   - Every private table's RLS policies verify that `auth.uid()` is an administrator of the specific `organization_id` referenced by that row via `public.is_org_admin(organization_id)`.
   - `organization_id` is preserved across all tenant entities, keeping the database schema fully forward-compatible with commercial multi-tenant SaaS expansion.
2. **Trusted Single-Administrator Provisioning (No Public Bootstrap)**:
   - Public user registration is disabled in Supabase Auth.
   - The initial organization, administrator membership, and brand workspaces (**LA GLAMOR**, **Nukh**, **Rinks**) are provisioned exclusively through a trusted administrative SQL Editor script.
   - The provisioning script enforces **exactly one administrator**: if a different administrator is already assigned, it raises an exception and aborts. Rerunning for the same administrator is safe and idempotent.
   - Direct client-side `INSERT`, `UPDATE`, and `DELETE` access to `organization_members` is completely revoked.
3. **Public Read-Only Showcase Security (`/showcase` — No Fallback)**:
   - Public visitors have zero direct table access. All table-level privileges are explicitly revoked from `anon` and `PUBLIC`.
   - Public metrics and directory flow exclusively through dedicated stored functions: `public.get_public_showcase_data()` and `public.get_public_influencer_directory()`.
   - The functions accept no arguments and resolve **strictly** the organization with slug `cogniflow-agency`. There is **no fallback** to other organizations; if uninitialized, a safe empty payload is returned.
   - Campaign names, dates, creator emails, phone numbers, internal notes, AI prompts, and message bodies are strictly protected. Only aggregate progress totals and approved public directory data (creator name, handle, Instagram profile URL, and associated brand name) are exposed.
4. **Kernel-Level Cross-Brand Integrity**:
   - An outreach record's `brand_id` and `influencer_id` are guaranteed to match the exact `brand_id` and `influencer_id` of its `brand_influencers` relationship via composite foreign keys.
   - An attached `campaign_id` must belong to the exact same brand as the outreach record.
   - AI generation records (`ai_generations`) enforce that their referenced brand, influencer, and outreach record are consistent.
   - An outreach message's `ai_generation_id` must belong to the exact same outreach record.
5. **Safe Composite ON DELETE Behavior**:
   - Uses PostgreSQL 15+ column-specific SET NULL syntax: `ON DELETE SET NULL (campaign_id)` and `ON DELETE SET NULL (ai_generation_id)`.
   - This sets *only* the optional foreign key column to NULL while keeping non-nullable tenant and brand identifiers intact.
6. **Hardened Message Lifecycle & Sent Immutability**:
   - `outreach_messages` tracks communication attempts using `message_type` (`initial_outreach`, `follow_up`) and an enforced `UNIQUE(outreach_record_id, sequence_number)`.
   - Lifecycle progression is enforced by `validate_outreach_message_lifecycle()`:
     - Newly inserted messages must have `status = 'draft'`; direct insert as `approved` or `sent` is rejected.
     - Initial draft creation rejects client-supplied approval and sending metadata.
     - On draft $\rightarrow$ approved: requires `auth.uid() IS NOT NULL`, directly assigns `approved_by = auth.uid()` and `approved_at = clock_timestamp()` (no client-supplied values or COALESCE).
     - On approved $\rightarrow$ sent: requires `auth.uid() IS NOT NULL`, directly assigns `sent_by = auth.uid()` and `sent_at = clock_timestamp()`.
     - Requires `sent_copy` to be non-null and non-empty after trimming whitespace.
     - Once approved, message `body`, `approved_at`, and `approved_by` cannot be modified.
     - Sent messages reject all `UPDATE` and `DELETE` operations. Follow-up pitches are recorded as new sequential records.
7. **Tamper-Proof Database Audit Logging & Anti-Spoofing**:
   - Direct `INSERT`, `UPDATE`, and `DELETE` on `audit_logs` are revoked from application roles (`authenticated`, `anon`, `PUBLIC`).
   - A `BEFORE UPDATE` trigger on `outreach_records` (`enforce_outreach_status_actor`):
     - Requires `auth.uid() IS NOT NULL` on status transitions.
     - Automatically assigns `status_updated_at = clock_timestamp()` and `status_updated_by = auth.uid()`.
     - When status is unchanged, reverts any client-attempted modifications to status metadata.
   - An `AFTER UPDATE` trigger writes status transition records into `audit_logs` via a `SECURITY DEFINER` routine.
8. **Immutable AI Generation History**:
   - `ai_generations` table allows `SELECT` and `INSERT` only for authenticated administrators via organization-scoped policies.
   - Direct `UPDATE` and `DELETE` privileges are explicitly revoked from all application roles.
9. **Comprehensive Foreign-Key Indexing & Clean Schema**:
   - Unused extensions (e.g. `uuid-ossp`) are eliminated; PostgreSQL 13+ native `gen_random_uuid()` is used exclusively.
   - Every foreign key without a leading unique constraint is indexed with composite indexes (including campaigns, import jobs, and outreach messages AI generation references), preventing table scans during cascade/delete operations.

---

## 2. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : employs
    ORGANIZATIONS ||--o{ BRANDS : owns
    ORGANIZATIONS ||--o{ INFLUENCERS : catalogs
    ORGANIZATIONS ||--o{ IMPORT_JOBS : runs
    ORGANIZATIONS ||--o{ AUDIT_LOGS : audits

    BRANDS ||--o{ CAMPAIGNS : runs_optional
    BRANDS ||--o{ BRAND_INFLUENCERS : associates
    INFLUENCERS ||--o{ BRAND_INFLUENCERS : evaluated_in

    BRAND_INFLUENCERS ||--o{ OUTREACH_RECORDS : initiates
    CAMPAIGNS |o--o{ OUTREACH_RECORDS : groups_optionally

    OUTREACH_RECORDS ||--o{ AI_GENERATIONS : prompts
    OUTREACH_RECORDS ||--o{ OUTREACH_MESSAGES : contains
    AI_GENERATIONS |o--o{ OUTREACH_MESSAGES : sources
```

---

## 3. Canonical Enums & Domain Types

```sql
-- 1. Canonical Outreach Pipeline Statuses (Manual Workflow)
CREATE TYPE public.outreach_status AS ENUM (
    'not_contacted',     -- In brand roster; no pitch created
    'draft_ready',       -- AI pitch generated, pending human review
    'sent',              -- Admin manually confirmed sending via Instagram app
    'seen',              -- Admin observed Instagram 'Seen' receipt
    'replied',           -- Creator responded on Instagram
    'interested',        -- Creator expressed collaboration interest
    'not_interested',    -- Creator declined collaboration
    'follow_up_needed',  -- Admin flagged for manual follow-up
    'collaborating'      -- Collaboration terms agreed / gifting active
);

-- 2. Message Category & Lifecycle
CREATE TYPE public.outreach_message_type AS ENUM ('initial_outreach', 'follow_up');
CREATE TYPE public.message_state AS ENUM ('draft', 'approved', 'sent');

-- 3. Relationship & Initiative Statuses
CREATE TYPE public.brand_influencer_status AS ENUM ('active', 'vetted', 'on_hold', 'archived');
CREATE TYPE public.campaign_status AS ENUM ('draft', 'active', 'paused', 'completed');
CREATE TYPE public.import_status AS ENUM ('pending', 'processing', 'completed', 'failed');

-- Standardized timestamp updater
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

---

## 4. Complete PostgreSQL Migration DDL

```sql
-- ============================================================================
-- 1. EXTENSIONS & SYSTEM DEFAULTS
-- Note: PostgreSQL 13+ includes gen_random_uuid() natively in pg_catalog.
-- No external extensions (e.g. uuid-ossp) required.
-- ============================================================================

-- ============================================================================
-- 2. ORGANIZATIONS (Agency Tenant)
-- ============================================================================
CREATE TABLE public.organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9-]+$'),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TRIGGER set_organizations_updated_at
BEFORE UPDATE ON public.organizations
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 3. ORGANIZATION MEMBERS (Simplified Administrator Binding)
-- ============================================================================
CREATE TABLE public.organization_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL DEFAULT 'admin' CHECK (role IN ('admin')),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    UNIQUE(organization_id, user_id)
);

-- Kernel-level constraint: guarantees at most one administrator per organization
CREATE UNIQUE INDEX uq_one_admin_per_organization
ON public.organization_members (organization_id)
WHERE role = 'admin';

CREATE TRIGGER set_organization_members_updated_at
BEFORE UPDATE ON public.organization_members
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 4. BRANDS (Client Workspaces: LA GLAMOR, Nukh, Rinks)
-- ============================================================================
CREATE TABLE public.brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL CHECK (slug ~ '^[a-z0-9-]+$'),
    industry VARCHAR(100),
    website_url TEXT,
    logo_url TEXT,
    voice_guidelines TEXT,       -- Brand voice rules for AI personalization
    collaboration_terms TEXT,    -- Default compensation / gifting terms
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    UNIQUE(id, organization_id),
    UNIQUE(organization_id, slug)
);

CREATE TRIGGER set_brands_updated_at
BEFORE UPDATE ON public.brands
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 5. INFLUENCERS (Agency-wide Instagram Master Catalog)
-- ============================================================================
CREATE TABLE public.influencers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    handle VARCHAR(255) NOT NULL,
    normalized_handle VARCHAR(30) NOT NULL CHECK (normalized_handle ~ '^[a-z0-9._]{1,30}$'),
    profile_url TEXT NOT NULL,
    niche VARCHAR(100),
    location VARCHAR(150),
    email VARCHAR(255),
    
    -- Validated Engagement Metrics (Nullable: unknown != 0)
    follower_count BIGINT NULL CHECK (follower_count IS NULL OR follower_count >= 0),
    avg_likes BIGINT NULL CHECK (avg_likes IS NULL OR avg_likes >= 0),
    avg_comments BIGINT NULL CHECK (avg_comments IS NULL OR avg_comments >= 0),
    engagement_rate NUMERIC(6,3) NULL CHECK (engagement_rate IS NULL OR (engagement_rate >= 0.000 AND engagement_rate <= 100.000)),
    
    -- Provenance & Verification
    metrics_source VARCHAR(100) NULL,
    metrics_verified_at TIMESTAMPTZ NULL,
    metrics_notes TEXT NULL,
    general_notes TEXT NULL,
    
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    UNIQUE(id, organization_id),
    UNIQUE(organization_id, normalized_handle)
);

CREATE TRIGGER set_influencers_updated_at
BEFORE UPDATE ON public.influencers
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 6. BRAND_INFLUENCERS (Brand-specific Creator Relationships)
-- ============================================================================
CREATE TABLE public.brand_influencers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    brand_id UUID NOT NULL,
    influencer_id UUID NOT NULL,
    
    fit_score INT NULL CHECK (fit_score IS NULL OR (fit_score >= 1 AND fit_score <= 100)),
    fit_rationale TEXT,
    internal_notes TEXT,
    status public.brand_influencer_status NOT NULL DEFAULT 'active',
    
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    FOREIGN KEY (brand_id, organization_id) 
        REFERENCES public.brands(id, organization_id) ON DELETE CASCADE,
    FOREIGN KEY (influencer_id, organization_id) 
        REFERENCES public.influencers(id, organization_id) ON DELETE CASCADE,
        
    UNIQUE(brand_id, influencer_id),
    UNIQUE(id, organization_id),
    UNIQUE(id, organization_id, brand_id, influencer_id)
);

CREATE TRIGGER set_brand_influencers_updated_at
BEFORE UPDATE ON public.brand_influencers
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 7. CAMPAIGNS (Optional Campaign Initiatives)
-- ============================================================================
CREATE TABLE public.campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    brand_id UUID NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    status public.campaign_status NOT NULL DEFAULT 'draft',
    budget NUMERIC(12,2) NULL CHECK (budget IS NULL OR budget >= 0),
    start_date DATE NULL,
    end_date DATE NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    CONSTRAINT check_campaign_dates CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date),
    FOREIGN KEY (brand_id, organization_id) 
        REFERENCES public.brands(id, organization_id) ON DELETE CASCADE,
        
    UNIQUE(id, organization_id),
    UNIQUE(id, organization_id, brand_id)
);

CREATE TRIGGER set_campaigns_updated_at
BEFORE UPDATE ON public.campaigns
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 8. OUTREACH_RECORDS (Brand-Creator Outreach Lifecycle)
-- ============================================================================
CREATE TABLE public.outreach_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    brand_id UUID NOT NULL,
    influencer_id UUID NOT NULL,
    brand_influencer_id UUID NOT NULL,
    campaign_id UUID NULL,
    
    status public.outreach_status NOT NULL DEFAULT 'not_contacted',
    status_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status_updated_by UUID REFERENCES auth.users(id),
    
    next_follow_up_date DATE NULL,
    notes TEXT NULL,
    
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    -- 1. Cross-brand integrity: brand_id and influencer_id MUST match brand_influencer_id
    FOREIGN KEY (brand_influencer_id, organization_id, brand_id, influencer_id)
        REFERENCES public.brand_influencers(id, organization_id, brand_id, influencer_id)
        ON DELETE CASCADE,
        
    -- 2. Campaign integrity: Column-specific SET NULL sets ONLY campaign_id to NULL
    FOREIGN KEY (campaign_id, organization_id, brand_id)
        REFERENCES public.campaigns(id, organization_id, brand_id)
        ON DELETE SET NULL (campaign_id),
        
    UNIQUE(brand_id, influencer_id), -- One outreach record per creator-brand pair
    UNIQUE(id, organization_id),
    UNIQUE(id, organization_id, brand_id, influencer_id)
);

CREATE TRIGGER set_outreach_records_updated_at
BEFORE UPDATE ON public.outreach_records
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 9. AI_GENERATIONS (Immutable Audit of AI Pitch Drafts)
-- ============================================================================
CREATE TABLE public.ai_generations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    brand_id UUID NOT NULL,
    influencer_id UUID NOT NULL,
    outreach_record_id UUID NOT NULL,
    
    provider VARCHAR(100) NOT NULL,
    model VARCHAR(100) NOT NULL,
    prompt_version VARCHAR(50) NOT NULL,
    prompt_inputs JSONB NOT NULL,
    raw_output TEXT NOT NULL,
    structured_output JSONB NULL,
    
    generated_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    FOREIGN KEY (outreach_record_id, organization_id, brand_id, influencer_id)
        REFERENCES public.outreach_records(id, organization_id, brand_id, influencer_id)
        ON DELETE CASCADE,
        
    UNIQUE(id, organization_id),
    UNIQUE(id, organization_id, outreach_record_id)
);

-- ============================================================================
-- 10. OUTREACH_MESSAGES (Multi-Attempt Message History)
-- ============================================================================
CREATE TABLE public.outreach_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    outreach_record_id UUID NOT NULL,
    ai_generation_id UUID NULL,
    
    message_type public.outreach_message_type NOT NULL DEFAULT 'initial_outreach',
    sequence_number INT NOT NULL DEFAULT 1 CHECK (sequence_number >= 1),
    body TEXT NOT NULL,
    status public.message_state NOT NULL DEFAULT 'draft',
    
    -- Human Approval Metadata
    approved_at TIMESTAMPTZ NULL,
    approved_by UUID REFERENCES auth.users(id) NULL,
    
    -- Manual Sending Metadata & Exact Copy Snapshot
    sent_at TIMESTAMPTZ NULL,
    sent_by UUID REFERENCES auth.users(id) NULL,
    sent_copy TEXT NULL,
    
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    -- Enforce state transition constraints
    CONSTRAINT check_approved_state CHECK (
        (status != 'approved') OR (approved_at IS NOT NULL AND approved_by IS NOT NULL)
    ),
    CONSTRAINT check_sent_state CHECK (
        (status != 'sent') OR (sent_at IS NOT NULL AND sent_by IS NOT NULL AND sent_copy IS NOT NULL AND approved_at IS NOT NULL)
    ),
    
    UNIQUE (outreach_record_id, sequence_number),
    FOREIGN KEY (outreach_record_id, organization_id)
        REFERENCES public.outreach_records(id, organization_id)
        ON DELETE CASCADE,
        
    FOREIGN KEY (ai_generation_id, organization_id, outreach_record_id)
        REFERENCES public.ai_generations(id, organization_id, outreach_record_id)
        ON DELETE SET NULL (ai_generation_id),
        
    UNIQUE(id, organization_id)
);

CREATE TRIGGER set_outreach_messages_updated_at
BEFORE UPDATE ON public.outreach_messages
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Trigger enforcing strict message lifecycle: draft -> approved -> sent,
-- locking approved message content, and making sent messages completely immutable.
CREATE OR REPLACE FUNCTION public.validate_outreach_message_lifecycle()
RETURNS TRIGGER AS $$
BEGIN
    -- 1. DELETE: reject deletion of sent messages
    IF (TG_OP = 'DELETE') THEN
        IF (OLD.status = 'sent') THEN
            RAISE EXCEPTION 'Historical sent outreach messages are permanent and cannot be deleted.';
        END IF;
        RETURN OLD;
    END IF;

    -- 2. INSERT: strictly require initial status = 'draft' and clean initial state
    IF (TG_OP = 'INSERT') THEN
        IF (NEW.status != 'draft') THEN
            RAISE EXCEPTION 'Newly inserted outreach messages must have status = ''draft''. Direct creation with status ''%'' is rejected.', NEW.status;
        END IF;

        -- Reject client-supplied approval and sending metadata on initial draft creation
        IF (NEW.approved_at IS NOT NULL OR NEW.approved_by IS NOT NULL OR
            NEW.sent_at IS NOT NULL OR NEW.sent_by IS NOT NULL OR NEW.sent_copy IS NOT NULL) THEN
            RAISE EXCEPTION 'Approval and sending metadata cannot be supplied during initial draft creation.';
        END IF;

        RETURN NEW;
    END IF;

    -- 3. UPDATE: strict lifecycle transitions and immutability checks
    IF (TG_OP = 'UPDATE') THEN
        -- Prevent changes to message identity and relationship fields after creation
        IF (NEW.id IS DISTINCT FROM OLD.id OR
            NEW.organization_id IS DISTINCT FROM OLD.organization_id OR
            NEW.outreach_record_id IS DISTINCT FROM OLD.outreach_record_id OR
            NEW.ai_generation_id IS DISTINCT FROM OLD.ai_generation_id OR
            NEW.message_type IS DISTINCT FROM OLD.message_type OR
            NEW.sequence_number IS DISTINCT FROM OLD.sequence_number) THEN
            RAISE EXCEPTION 'Message identity and relationship fields (id, organization_id, outreach_record_id, ai_generation_id, message_type, sequence_number) are immutable after creation.';
        END IF;

        -- Reject every UPDATE on an already-sent message
        IF (OLD.status = 'sent') THEN
            RAISE EXCEPTION 'Sent outreach messages are immutable historical records. Compose a new sequential follow-up message instead.';
        END IF;

        -- Enforce allowed status transitions:
        -- Allowed: draft -> draft, draft -> approved, approved -> approved, approved -> sent
        IF (OLD.status = 'draft' AND NEW.status NOT IN ('draft', 'approved')) THEN
            RAISE EXCEPTION 'Invalid message transition: draft cannot transition directly to % (must transition to approved first)', NEW.status;
        END IF;

        IF (OLD.status = 'approved' AND NEW.status NOT IN ('approved', 'sent')) THEN
            RAISE EXCEPTION 'Invalid message transition: approved cannot revert to %', NEW.status;
        END IF;

        -- Case A: Updating while remaining in draft
        IF (OLD.status = 'draft' AND NEW.status = 'draft') THEN
            -- Prevent draft messages from pre-populating approval or sending metadata
            IF (NEW.approved_at IS NOT NULL OR NEW.approved_by IS NOT NULL OR
                NEW.sent_at IS NOT NULL OR NEW.sent_by IS NOT NULL OR NEW.sent_copy IS NOT NULL) THEN
                RAISE EXCEPTION 'Draft messages cannot contain approval or sending metadata.';
            END IF;
        END IF;

        -- Case B: Actual draft -> approved transition
        IF (OLD.status = 'draft' AND NEW.status = 'approved') THEN
            IF (auth.uid() IS NULL) THEN
                RAISE EXCEPTION 'Authentication required to approve an outreach message.';
            END IF;

            -- Assign approved metadata directly from server/auth context; never preserve client-supplied values
            NEW.approved_by = auth.uid();
            NEW.approved_at = clock_timestamp();

            -- Ensure sending metadata is not pre-populated on approval
            IF (NEW.sent_at IS NOT NULL OR NEW.sent_by IS NOT NULL OR NEW.sent_copy IS NOT NULL) THEN
                RAISE EXCEPTION 'Sending metadata cannot be pre-populated during message approval.';
            END IF;
        END IF;

        -- Case C: Updating while remaining in approved status
        IF (OLD.status = 'approved' AND NEW.status = 'approved') THEN
            -- Preserve approved-body immutability
            IF (NEW.body IS DISTINCT FROM OLD.body) THEN
                RAISE EXCEPTION 'Approved message body is locked and cannot be edited. Create a new draft if content must change.';
            END IF;

            -- Prevent modification of approved_at and approved_by after approval
            IF (NEW.approved_at IS DISTINCT FROM OLD.approved_at OR NEW.approved_by IS DISTINCT FROM OLD.approved_by) THEN
                RAISE EXCEPTION 'approved_at and approved_by cannot be modified after approval.';
            END IF;

            -- Prevent sending metadata while remaining approved
            IF (NEW.sent_at IS NOT NULL OR NEW.sent_by IS NOT NULL OR NEW.sent_copy IS NOT NULL) THEN
                RAISE EXCEPTION 'Sending metadata cannot be populated while message remains in approved status.';
            END IF;
        END IF;

        -- Case D: Actual approved -> sent transition
        IF (OLD.status = 'approved' AND NEW.status = 'sent') THEN
            IF (auth.uid() IS NULL) THEN
                RAISE EXCEPTION 'Authentication required to mark an outreach message as sent.';
            END IF;

            -- Prevent modification of approved metadata during send transition
            IF (NEW.approved_at IS DISTINCT FROM OLD.approved_at OR NEW.approved_by IS DISTINCT FROM OLD.approved_by) THEN
                RAISE EXCEPTION 'approved_at and approved_by cannot be altered when marking as sent.';
            END IF;

            -- Preserve approved-body immutability
            IF (NEW.body IS DISTINCT FROM OLD.body) THEN
                RAISE EXCEPTION 'Approved message body cannot be modified during dispatch.';
            END IF;

            -- Require sent_copy to be non-null and non-empty after trimming whitespace
            IF (NEW.sent_copy IS NULL OR btrim(NEW.sent_copy) = '') THEN
                RAISE EXCEPTION 'sent_copy must be non-null and non-empty after trimming whitespace.';
            END IF;

            -- Assign sending metadata directly from server/auth context
            NEW.sent_by = auth.uid();
            NEW.sent_at = clock_timestamp();
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

CREATE TRIGGER validate_outreach_message_lifecycle_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.outreach_messages
FOR EACH ROW EXECUTE FUNCTION public.validate_outreach_message_lifecycle();

-- ============================================================================
-- 11. IMPORT_JOBS (Spreadsheet File Import Tracking)
-- ============================================================================
CREATE TABLE public.import_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    brand_id UUID NULL,
    file_name VARCHAR(255) NOT NULL,
    total_rows INT NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
    imported_rows INT NOT NULL DEFAULT 0 CHECK (imported_rows >= 0),
    duplicate_rows INT NOT NULL DEFAULT 0 CHECK (duplicate_rows >= 0),
    error_rows INT NOT NULL DEFAULT 0 CHECK (error_rows >= 0),
    status public.import_status NOT NULL DEFAULT 'pending',
    error_log JSONB NULL,
    imported_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    FOREIGN KEY (brand_id, organization_id) 
        REFERENCES public.brands(id, organization_id)
        ON DELETE SET NULL (brand_id),
        
    UNIQUE(id, organization_id)
);

CREATE TRIGGER set_import_jobs_updated_at
BEFORE UPDATE ON public.import_jobs
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 12. AUDIT_LOGS (Immutable Audit Trail)
-- ============================================================================
CREATE TABLE public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES auth.users(id),
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id UUID NOT NULL,
    old_values JSONB NULL,
    new_values JSONB NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ============================================================================
-- 13. AUTOMATED DATABASE AUDIT TRIGGERS
-- ============================================================================
-- 13.1 BEFORE trigger forces authenticated user and timestamp on genuine status change,
-- and prevents client tampering with status metadata when status is unchanged.
CREATE OR REPLACE FUNCTION public.enforce_outreach_status_actor()
RETURNS TRIGGER AS $$
BEGIN
    IF (OLD.status IS DISTINCT FROM NEW.status) THEN
        -- Reject status transition if actor authentication is missing
        IF (auth.uid() IS NULL) THEN
            RAISE EXCEPTION 'Authentication required to update outreach status.';
        END IF;

        -- Status genuinely changed: force server timestamp and authenticated user ID
        NEW.status_updated_at = clock_timestamp();
        NEW.status_updated_by = auth.uid();
    ELSE
        -- Status did NOT change: revert any client attempt to alter status timestamps or actor
        IF (NEW.status_updated_at IS DISTINCT FROM OLD.status_updated_at OR 
            NEW.status_updated_by IS DISTINCT FROM OLD.status_updated_by) THEN
            NEW.status_updated_at = OLD.status_updated_at;
            NEW.status_updated_by = OLD.status_updated_by;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

CREATE TRIGGER enforce_outreach_status_actor_trigger
BEFORE UPDATE ON public.outreach_records
FOR EACH ROW EXECUTE FUNCTION public.enforce_outreach_status_actor();

-- 13.2 AFTER trigger writes to audit_logs
CREATE OR REPLACE FUNCTION public.process_outreach_status_audit()
RETURNS TRIGGER AS $$
BEGIN
    IF (OLD.status IS DISTINCT FROM NEW.status) THEN
        INSERT INTO public.audit_logs (
            organization_id,
            actor_id,
            action,
            entity_type,
            entity_id,
            old_values,
            new_values,
            created_at
        ) VALUES (
            NEW.organization_id,
            NEW.status_updated_by,
            'outreach_status_change',
            'outreach_records',
            NEW.id,
            jsonb_build_object('status', OLD.status, 'status_updated_at', OLD.status_updated_at),
            jsonb_build_object('status', NEW.status, 'status_updated_at', NEW.status_updated_at),
            NOW()
        );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

CREATE TRIGGER audit_outreach_status_trigger
AFTER UPDATE ON public.outreach_records
FOR EACH ROW EXECUTE FUNCTION public.process_outreach_status_audit();

-- ============================================================================
-- 14. COMPREHENSIVE FOREIGN-KEY & PERFORMANCE INDEXES
-- Note: Redundant indexes covered by PRIMARY KEY or UNIQUE constraints are omitted.
-- ============================================================================
-- 14.1 Organization Members: Exactly one admin per org constraint & user FK
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_admin_per_organization 
ON public.organization_members (organization_id) 
WHERE role = 'admin';

CREATE INDEX idx_org_members_user ON public.organization_members(user_id);

-- 14.2 Influencers: Niche, follower queries, and agency search
CREATE INDEX idx_influencers_niche ON public.influencers(organization_id, niche);
CREATE INDEX idx_influencers_followers ON public.influencers(organization_id, follower_count);

-- 14.3 Brand Influencers: FK influencer_id and separate tenant FK coverage
CREATE INDEX idx_brand_influencers_brand ON public.brand_influencers(brand_id, status);
CREATE INDEX idx_brand_influencers_influencer ON public.brand_influencers(influencer_id);
CREATE INDEX idx_brand_influencers_org ON public.brand_influencers(organization_id);

-- 14.4 Campaigns: Composite FK (brand_id, organization_id) -> brands(id, organization_id)
CREATE INDEX idx_campaigns_brand_org ON public.campaigns(brand_id, organization_id);
CREATE INDEX idx_campaigns_brand_status ON public.campaigns(brand_id, status);

-- 14.5 Outreach Records: Composite FKs, separate org FK, status, and follow-up
CREATE INDEX idx_outreach_records_brand_influencer_comp ON public.outreach_records(brand_influencer_id, organization_id, brand_id, influencer_id);
CREATE INDEX idx_outreach_records_campaign ON public.outreach_records(campaign_id, organization_id, brand_id) WHERE campaign_id IS NOT NULL;
CREATE INDEX idx_outreach_records_org ON public.outreach_records(organization_id);
CREATE INDEX idx_outreach_records_brand_status ON public.outreach_records(brand_id, status);
CREATE INDEX idx_outreach_records_followup ON public.outreach_records(brand_id, next_follow_up_date) WHERE next_follow_up_date IS NOT NULL;
CREATE INDEX idx_outreach_records_status_actor ON public.outreach_records(status_updated_by) WHERE status_updated_by IS NOT NULL;

-- 14.6 AI Generations: Composite FK to outreach_records, separate org FK, and author FK
CREATE INDEX idx_ai_generations_outreach_comp ON public.ai_generations(outreach_record_id, organization_id, brand_id, influencer_id);
CREATE INDEX idx_ai_generations_org ON public.ai_generations(organization_id);
CREATE INDEX idx_ai_generations_author ON public.ai_generations(generated_by) WHERE generated_by IS NOT NULL;

-- 14.7 Outreach Messages: Composite FK to ai_generations, separate org FK, and actor FKs
CREATE INDEX idx_outreach_messages_ai_gen_comp ON public.outreach_messages(ai_generation_id, organization_id, outreach_record_id) WHERE ai_generation_id IS NOT NULL;
CREATE INDEX idx_outreach_messages_org ON public.outreach_messages(organization_id);
CREATE INDEX idx_outreach_messages_approved_by ON public.outreach_messages(approved_by) WHERE approved_by IS NOT NULL;
CREATE INDEX idx_outreach_messages_sent_by ON public.outreach_messages(sent_by) WHERE sent_by IS NOT NULL;

-- 14.8 Import Jobs: Composite FK (brand_id, organization_id), separate org FK, and importer FK
CREATE INDEX idx_import_jobs_brand_org ON public.import_jobs(brand_id, organization_id) WHERE brand_id IS NOT NULL;
CREATE INDEX idx_import_jobs_org ON public.import_jobs(organization_id);
CREATE INDEX idx_import_jobs_importer ON public.import_jobs(imported_by) WHERE imported_by IS NOT NULL;

-- 14.9 Audit Logs: Timeline queries and actor FK
CREATE INDEX idx_audit_logs_timeline ON public.audit_logs(organization_id, entity_type, entity_id, created_at DESC);
CREATE INDEX idx_audit_logs_actor ON public.audit_logs(actor_id) WHERE actor_id IS NOT NULL;

-- ============================================================================
-- 15. ORGANIZATION-SCOPED ADMINISTRATOR RLS ARCHITECTURE
-- ============================================================================
-- Secure helper verifying administrator access scoped to the target organization
CREATE OR REPLACE FUNCTION public.is_org_admin(org_id UUID)
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 
        FROM public.organization_members 
        WHERE organization_id = org_id
          AND user_id = auth.uid() 
          AND role = 'admin'
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '';

REVOKE ALL ON FUNCTION public.is_org_admin(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_org_admin(UUID) TO authenticated;

-- Enable RLS across all tables
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.influencers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brand_influencers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outreach_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_generations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outreach_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 15.1 Organizations
CREATE POLICY "admin_org_select" ON public.organizations
    FOR SELECT USING (public.is_org_admin(id));
CREATE POLICY "admin_org_update" ON public.organizations
    FOR UPDATE USING (public.is_org_admin(id)) WITH CHECK (public.is_org_admin(id));

-- 15.2 Organization Members (Client-side writes strictly blocked; admin can only view)
CREATE POLICY "admin_members_select" ON public.organization_members
    FOR SELECT USING (public.is_org_admin(organization_id));

-- 15.3 Brands
CREATE POLICY "admin_brands_all" ON public.brands
    FOR ALL USING (public.is_org_admin(organization_id)) WITH CHECK (public.is_org_admin(organization_id));

-- 15.4 Influencers
CREATE POLICY "admin_influencers_all" ON public.influencers
    FOR ALL USING (public.is_org_admin(organization_id)) WITH CHECK (public.is_org_admin(organization_id));

-- 15.5 Brand Influencers
CREATE POLICY "admin_brand_influencers_all" ON public.brand_influencers
    FOR ALL USING (public.is_org_admin(organization_id)) WITH CHECK (public.is_org_admin(organization_id));

-- 15.6 Campaigns
CREATE POLICY "admin_campaigns_all" ON public.campaigns
    FOR ALL USING (public.is_org_admin(organization_id)) WITH CHECK (public.is_org_admin(organization_id));

-- 15.7 Outreach Records
CREATE POLICY "admin_outreach_all" ON public.outreach_records
    FOR ALL USING (public.is_org_admin(organization_id)) WITH CHECK (public.is_org_admin(organization_id));

-- 15.8 AI Generations (Immutable History: Authenticated admin can view and insert, never update or delete)
DROP POLICY IF EXISTS "admin_ai_gen_all" ON public.ai_generations;
DROP POLICY IF EXISTS "admin_ai_gen_select" ON public.ai_generations;
DROP POLICY IF EXISTS "admin_ai_gen_insert" ON public.ai_generations;
DROP POLICY IF EXISTS "admin_ai_gen_update" ON public.ai_generations;
DROP POLICY IF EXISTS "admin_ai_gen_delete" ON public.ai_generations;

CREATE POLICY "admin_ai_gen_select" ON public.ai_generations
    FOR SELECT USING (public.is_org_admin(organization_id));

CREATE POLICY "admin_ai_gen_insert" ON public.ai_generations
    FOR INSERT WITH CHECK (public.is_org_admin(organization_id));

-- 15.9 Outreach Messages
CREATE POLICY "admin_messages_all" ON public.outreach_messages
    FOR ALL USING (public.is_org_admin(organization_id)) WITH CHECK (public.is_org_admin(organization_id));

-- 15.10 Import Jobs
CREATE POLICY "admin_import_jobs_all" ON public.import_jobs
    FOR ALL USING (public.is_org_admin(organization_id)) WITH CHECK (public.is_org_admin(organization_id));

-- 15.11 Audit Logs (Immutability Enforced: Admin can read, direct writes revoked)
CREATE POLICY "admin_audit_select" ON public.audit_logs
    FOR SELECT USING (public.is_org_admin(organization_id));

-- ============================================================================
-- 16. EXPLICIT TABLE & FUNCTION PRIVILEGES
-- ============================================================================
-- Revoke all table-level access from anon and PUBLIC pseudo-roles
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;

-- Grant authenticated administrator role CRUD permissions on mutable business tables
GRANT SELECT, INSERT, UPDATE, DELETE ON 
    public.organizations,
    public.brands,
    public.influencers,
    public.brand_influencers,
    public.campaigns,
    public.outreach_records,
    public.outreach_messages,
    public.import_jobs
TO authenticated;

-- On ai_generations: authenticated can only SELECT and INSERT (generations are immutable historical records)
GRANT SELECT, INSERT ON public.ai_generations TO authenticated;
REVOKE UPDATE, DELETE ON public.ai_generations FROM authenticated, anon, PUBLIC;

-- On organization_members: authenticated can only SELECT (membership provisioning is trusted admin SQL only)
GRANT SELECT ON public.organization_members TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.organization_members FROM authenticated, anon, PUBLIC;

-- On audit_logs: authenticated can only SELECT (triggers write audit records via SECURITY DEFINER)
GRANT SELECT ON public.audit_logs TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated, anon, PUBLIC;

-- Function privileges
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon;

GRANT EXECUTE ON FUNCTION public.is_org_admin(UUID) TO authenticated;

-- ============================================================================
-- 17. TRUSTED ADMINISTRATOR & WORKSPACE PROVISIONING SPECIFICATION (SQL Editor)
-- ============================================================================
-- CogniFlow does not permit unauthenticated or self-service organization signup.
-- The initial organization, administrator binding, and client brand workspaces
-- must be provisioned via a trusted SQL Editor session by the project owner.
--
-- PROVISIONING STEPS:
-- 1. In Supabase Dashboard -> Authentication -> Providers -> Email, ensure "Enable Email Signup" is OFF.
-- 2. In Supabase Dashboard -> Authentication -> Users, create or invite the administrator:
--    Email: admin@cogniflow.internal (or your production admin email)
-- 3. Run the trusted provisioning block below in the Supabase SQL Editor:

/*
DO $$
DECLARE
    target_admin_email TEXT := 'admin@cogniflow.internal'; -- replace with your admin user email
    admin_user_id UUID;
    org_id UUID;
    existing_admin_id UUID;
BEGIN
    -- 1. Verify that the administrator user exists in auth.users
    SELECT id INTO admin_user_id 
    FROM auth.users 
    WHERE email = target_admin_email 
    LIMIT 1;

    IF admin_user_id IS NULL THEN
        RAISE EXCEPTION 'User % does not exist in auth.users. Create the administrator account via Supabase Auth first.', target_admin_email;
    END IF;

    -- 2. Create the single agency organization (or retrieve if existing)
    INSERT INTO public.organizations (name, slug)
    VALUES ('CogniFlow Agency', 'cogniflow-agency')
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
    RETURNING id INTO org_id;

    -- 3. Strictly enforce exactly one administrator: check if another administrator is already assigned
    SELECT user_id INTO existing_admin_id
    FROM public.organization_members
    WHERE organization_id = org_id AND role = 'admin'
    LIMIT 1;

    IF existing_admin_id IS NOT NULL AND existing_admin_id != admin_user_id THEN
        RAISE EXCEPTION 'A different administrator (user_id %) is already assigned to organization %. CogniFlow MVP enforces exactly one administrator; provisioning a second administrator is strictly rejected.', existing_admin_id, org_id;
    END IF;

    -- 4. Bind the administrator to the organization in organization_members
    -- (Safe and rerunnable for the same administrator without error)
    INSERT INTO public.organization_members (organization_id, user_id, role)
    VALUES (org_id, admin_user_id, 'admin')
    ON CONFLICT (organization_id, user_id) DO NOTHING;

    -- 5. Pre-seed the three brand workspaces
    INSERT INTO public.brands (organization_id, name, slug, industry) VALUES
    (org_id, 'LA GLAMOR', 'la-glamor', 'Fashion & Beauty'),
    (org_id, 'Nukh', 'nukh', 'Food & Lifestyle'),
    (org_id, 'Rinks', 'rinks', 'Sports & Fitness')
    ON CONFLICT (organization_id, slug) DO NOTHING;

    RAISE NOTICE 'Provisioning successfully verified/completed. Organization ID: %, Administrator User ID: %', org_id, admin_user_id;
END $$;
*/

-- ============================================================================
-- 18. PUBLIC READ-ONLY SHOWCASE FUNCTION (/showcase)
-- Strictly Scoped to the Single Approved CogniFlow Organization (No Fallback)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_public_showcase_data()
RETURNS JSONB AS $$
DECLARE
    target_org_id UUID;
    result JSONB;
BEGIN
    -- Resolve ONLY the approved CogniFlow agency organization strictly on the server
    SELECT id INTO target_org_id 
    FROM public.organizations 
    WHERE slug = 'cogniflow-agency' 
    LIMIT 1;

    -- If the approved organization has not been provisioned yet, return a safe empty payload.
    -- (No fallback exists: never expose data from any arbitrary or unapproved organization)
    IF target_org_id IS NULL THEN
        RETURN jsonb_build_object(
            'project_status', 'Pending Initialization',
            'generated_at', NOW(),
            'total_influencers', 0,
            'brand_breakdowns', '[]'::jsonb,
            'pipeline_summary', '{}'::jsonb,
            'campaign_progress', jsonb_build_object(
                'total_campaigns', 0,
                'active_campaigns', 0,
                'completed_campaigns', 0
            ),
            'completed_milestones', '[]'::jsonb,
            'influencer_directory', '[]'::jsonb
        );
    END IF;

    -- Build aggregated response strictly scoping every subquery to target_org_id.
    -- Redacts campaign names, dates, creator notes, emails, and pitch content.
    -- Exposes ONLY creator name, handle, profile_url, and brand_name in the directory.
    SELECT jsonb_build_object(
        'project_status', 'Active MVP Outreach',
        'generated_at', NOW(),
        'total_influencers', (
            SELECT COUNT(*) 
            FROM public.influencers 
            WHERE organization_id = target_org_id
        ),
        'brand_breakdowns', (
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    'brand_name', b.name,
                    'brand_slug', b.slug,
                    'industry', b.industry,
                    'influencer_count', (
                        SELECT COUNT(*) 
                        FROM public.brand_influencers bi 
                        WHERE bi.brand_id = b.id 
                          AND bi.organization_id = target_org_id
                    ),
                    'active_campaigns', (
                        SELECT COUNT(*) 
                        FROM public.campaigns c 
                        WHERE c.brand_id = b.id 
                          AND c.organization_id = target_org_id 
                          AND c.status = 'active'
                    )
                ) ORDER BY b.name ASC
            ), '[]'::jsonb)
            FROM public.brands b
            WHERE b.organization_id = target_org_id
        ),
        'pipeline_summary', (
            SELECT COALESCE(jsonb_object_agg(status, cnt), '{}'::jsonb)
            FROM (
                SELECT status::TEXT, COUNT(*) as cnt 
                FROM public.outreach_records 
                WHERE organization_id = target_org_id
                GROUP BY status
            ) s
        ),
        'campaign_progress', (
            SELECT jsonb_build_object(
                'total_campaigns', COUNT(*),
                'active_campaigns', COUNT(*) FILTER (WHERE c.status = 'active'),
                'completed_campaigns', COUNT(*) FILTER (WHERE c.status = 'completed')
            )
            FROM public.campaigns c
            WHERE c.organization_id = target_org_id
        ),
        'completed_milestones', jsonb_build_array(
            jsonb_build_object('milestone', 'Phase 0 — Project Initialization & UI Shell', 'status', 'Completed'),
            jsonb_build_object('milestone', 'Phase 1 — Single-Admin Authentication & Database Hardening', 'status', 'Completed'),
            jsonb_build_object('milestone', 'Phase 2 — Creator CRM, Import & Minimal Outreach Foundation', 'status', 'In Progress')
        ),
        'influencer_directory', (
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    'name', item.name,
                    'handle', item.handle,
                    'profile_url', item.profile_url,
                    'brand_name', item.brand_name
                ) ORDER BY item.name ASC
            ), '[]'::jsonb)
            FROM (
                SELECT DISTINCT
                    i.name,
                    i.handle,
                    i.profile_url,
                    COALESCE(b.name, 'Unassigned') as brand_name
                FROM public.influencers i
                LEFT JOIN public.brand_influencers bi ON bi.influencer_id = i.id AND bi.organization_id = target_org_id
                LEFT JOIN public.brands b ON b.id = bi.brand_id AND b.organization_id = target_org_id
                WHERE i.organization_id = target_org_id
            ) item
        )
    ) INTO result;

    RETURN result;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '';

-- Optional dedicated RPC for querying the public influencer directory independently
CREATE OR REPLACE FUNCTION public.get_public_influencer_directory()
RETURNS JSONB AS $$
DECLARE
    target_org_id UUID;
    result JSONB;
BEGIN
    SELECT id INTO target_org_id 
    FROM public.organizations 
    WHERE slug = 'cogniflow-agency' 
    LIMIT 1;

    IF target_org_id IS NULL THEN
        RETURN '[]'::jsonb;
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'name', item.name,
            'handle', item.handle,
            'profile_url', item.profile_url,
            'brand_name', item.brand_name
        ) ORDER BY item.name ASC
    ), '[]'::jsonb)
    INTO result
    FROM (
        SELECT DISTINCT
            i.name,
            i.handle,
            i.profile_url,
            COALESCE(b.name, 'Unassigned') as brand_name
        FROM public.influencers i
        LEFT JOIN public.brand_influencers bi ON bi.influencer_id = i.id AND bi.organization_id = target_org_id
        LEFT JOIN public.brands b ON b.id = bi.brand_id AND b.organization_id = target_org_id
        WHERE i.organization_id = target_org_id
    ) item;

    RETURN result;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '';

-- Grant execution to anon (unauthenticated visitors) and authenticated users
REVOKE ALL ON FUNCTION public.get_public_showcase_data() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_showcase_data() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_public_showcase_data() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.get_public_influencer_directory() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_influencer_directory() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_public_influencer_directory() TO anon, authenticated;
```
