<div align="center">

<img src="./assets/cogniflow-divider.svg" alt="" width="100%" />

# CogniFlow Database Architecture

Complete entity-relationship model, column types, constraints, triggers, and Row-Level Security (RLS) boundaries for PostgreSQL (`supabase/migrations/20261111000000_init_cogniflow_v4_2.sql`).

[Back to README](../README.md)

<img src="./assets/cogniflow-divider.svg" alt="" width="100%" />

</div>

## Overview

CogniFlow stores all application data in **11 business tables** inside the `public` PostgreSQL schema, linked to Supabase's managed `auth.users` table (`AUTH_USERS` in the diagram below). Every business table carries a `NOT NULL` `organization_id` foreign key to `organizations(id)` and enforces organization-scoped isolation via Row-Level Security (`public.is_org_admin(organization_id)`).

The initial migration creates the business tables and their constraints. Subsequent migrations extend showcase functions and provision additional brand workspaces; the current local, untracked `20261211181900_showcase_progress_by_influencer_creation_date.sql` updates showcase progress aggregation without adding a business table or column.

## Complete Entity-Relationship Diagram

```mermaid
erDiagram
    AUTH_USERS ||--o{ ORGANIZATION_MEMBERS : "authenticates"
    AUTH_USERS ||--o{ OUTREACH_RECORDS : "status_actor"
    AUTH_USERS ||--o{ AI_GENERATIONS : "generation_actor"
    AUTH_USERS ||--o{ OUTREACH_MESSAGES : "approver_or_sender"
    AUTH_USERS ||--o{ IMPORT_JOBS : "importer"
    AUTH_USERS ||--o{ AUDIT_LOGS : "audit_actor"
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : "has_members"
    ORGANIZATIONS ||--o{ BRANDS : "owns"
    ORGANIZATIONS ||--o{ INFLUENCERS : "catalogs"
    ORGANIZATIONS ||--o{ BRAND_INFLUENCERS : "scopes"
    ORGANIZATIONS ||--o{ CAMPAIGNS : "scopes"
    ORGANIZATIONS ||--o{ OUTREACH_RECORDS : "scopes"
    ORGANIZATIONS ||--o{ AI_GENERATIONS : "scopes"
    ORGANIZATIONS ||--o{ OUTREACH_MESSAGES : "scopes"
    ORGANIZATIONS ||--o{ IMPORT_JOBS : "tracks"
    ORGANIZATIONS ||--o{ AUDIT_LOGS : "records"

    BRANDS ||--o{ BRAND_INFLUENCERS : "includes"
    INFLUENCERS ||--o{ BRAND_INFLUENCERS : "assigned_to"
    BRANDS ||--o{ CAMPAIGNS : "manages"
    BRANDS |o--o{ IMPORT_JOBS : "targets"

    BRAND_INFLUENCERS ||--o| OUTREACH_RECORDS : "tracks"
    CAMPAIGNS |o--o{ OUTREACH_RECORDS : "groups"

    OUTREACH_RECORDS ||--o{ AI_GENERATIONS : "generates"
    OUTREACH_RECORDS ||--o{ OUTREACH_MESSAGES : "contains"
    AI_GENERATIONS |o--o{ OUTREACH_MESSAGES : "originates"

    AUTH_USERS {
        uuid id
    }
    ORGANIZATIONS {
        uuid id PK
        varchar name
        varchar slug UK
        timestamptz created_at
        timestamptz updated_at
    }
    ORGANIZATION_MEMBERS {
        uuid id PK
        uuid organization_id FK
        uuid user_id FK
        varchar role
        timestamptz created_at
        timestamptz updated_at
    }
    BRANDS {
        uuid id PK
        uuid organization_id FK
        varchar name
        varchar slug
        varchar industry
        text website_url
        text logo_url
        text voice_guidelines
        text collaboration_terms
        timestamptz created_at
        timestamptz updated_at
    }
    INFLUENCERS {
        uuid id PK
        uuid organization_id FK
        varchar name
        varchar handle
        varchar normalized_handle
        text profile_url
        varchar niche
        varchar location
        varchar email
        bigint follower_count
        bigint avg_likes
        bigint avg_comments
        numeric engagement_rate
        varchar metrics_source
        timestamptz metrics_verified_at
        text metrics_notes
        text general_notes
        timestamptz created_at
        timestamptz updated_at
    }
    BRAND_INFLUENCERS {
        uuid id PK
        uuid organization_id FK
        uuid brand_id FK
        uuid influencer_id FK
        int fit_score
        text fit_rationale
        text internal_notes
        brand_influencer_status status
        timestamptz created_at
        timestamptz updated_at
    }
    CAMPAIGNS {
        uuid id PK
        uuid organization_id FK
        uuid brand_id FK
        varchar name
        text description
        campaign_status status
        numeric budget
        date start_date
        date end_date
        timestamptz created_at
        timestamptz updated_at
    }
    OUTREACH_RECORDS {
        uuid id PK
        uuid organization_id FK
        uuid brand_id FK
        uuid influencer_id FK
        uuid brand_influencer_id FK
        uuid campaign_id FK
        outreach_status status
        timestamptz status_updated_at
        uuid status_updated_by FK
        date next_follow_up_date
        text notes
        timestamptz created_at
        timestamptz updated_at
    }
    AI_GENERATIONS {
        uuid id PK
        uuid organization_id FK
        uuid brand_id FK
        uuid influencer_id FK
        uuid outreach_record_id FK
        varchar provider
        varchar model
        varchar prompt_version
        jsonb prompt_inputs
        text raw_output
        jsonb structured_output
        uuid generated_by FK
        timestamptz created_at
    }
    OUTREACH_MESSAGES {
        uuid id PK
        uuid organization_id FK
        uuid outreach_record_id FK
        uuid ai_generation_id FK
        outreach_message_type message_type
        int sequence_number
        text body
        message_state status
        timestamptz approved_at
        uuid approved_by FK
        timestamptz sent_at
        uuid sent_by FK
        text sent_copy
        timestamptz created_at
        timestamptz updated_at
    }
    IMPORT_JOBS {
        uuid id PK
        uuid organization_id FK
        uuid brand_id FK
        varchar file_name
        int total_rows
        int imported_rows
        int duplicate_rows
        int error_rows
        import_status status
        jsonb error_log
        uuid imported_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    AUDIT_LOGS {
        uuid id PK
        uuid organization_id FK
        uuid actor_id FK
        varchar action
        varchar entity_type
        uuid entity_id
        jsonb old_values
        jsonb new_values
        timestamptz created_at
    }
```

The diagram uses PostgreSQL base types for readability. The full declarations below include `VARCHAR` lengths, `NUMERIC` precision, nullability, and defaults.

## Complete column declarations

The following inventory records all columns in the 11 business tables. `NOT NULL` and defaults follow the initial table-creation migration.

### `organizations`

| Column | Type | Nullability and default |
|---|---|---|
| `id` | `UUID` | `NOT NULL DEFAULT gen_random_uuid()`; primary key |
| `name` | `VARCHAR(255)` | `NOT NULL` |
| `slug` | `VARCHAR(255)` | `NOT NULL`; unique; check `slug ~ '^[a-z0-9-]+$'` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### `organization_members`

| Column | Type | Nullability and default |
|---|---|---|
| `id` | `UUID` | `NOT NULL DEFAULT gen_random_uuid()`; primary key |
| `organization_id` | `UUID` | `NOT NULL`; references `organizations(id)` with `ON DELETE CASCADE` |
| `user_id` | `UUID` | `NOT NULL`; references `auth.users(id)` with `ON DELETE CASCADE` |
| `role` | `VARCHAR(50)` | `NOT NULL DEFAULT 'admin'`; check `role IN ('admin')` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### `brands`

| Column | Type | Nullability and default |
|---|---|---|
| `id` | `UUID` | `NOT NULL DEFAULT gen_random_uuid()`; primary key |
| `organization_id` | `UUID` | `NOT NULL`; references `organizations(id)` with `ON DELETE CASCADE` |
| `name` | `VARCHAR(255)` | `NOT NULL` |
| `slug` | `VARCHAR(255)` | `NOT NULL`; check `slug ~ '^[a-z0-9-]+$'` |
| `industry` | `VARCHAR(100)` | Nullable |
| `website_url` | `TEXT` | Nullable |
| `logo_url` | `TEXT` | Nullable |
| `voice_guidelines` | `TEXT` | Nullable |
| `collaboration_terms` | `TEXT` | Nullable |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### `influencers`

| Column | Type | Nullability and default |
|---|---|---|
| `id` | `UUID` | `NOT NULL DEFAULT gen_random_uuid()`; primary key |
| `organization_id` | `UUID` | `NOT NULL`; references `organizations(id)` with `ON DELETE CASCADE` |
| `name` | `VARCHAR(255)` | `NOT NULL` |
| `handle` | `VARCHAR(255)` | `NOT NULL` |
| `normalized_handle` | `VARCHAR(30)` | `NOT NULL`; check `normalized_handle ~ '^[a-z0-9._]{1,30}$'` |
| `profile_url` | `TEXT` | `NOT NULL` |
| `niche` | `VARCHAR(100)` | Nullable |
| `location` | `VARCHAR(150)` | Nullable |
| `email` | `VARCHAR(255)` | Nullable |
| `follower_count` | `BIGINT` | Nullable; if present, must be non-negative |
| `avg_likes` | `BIGINT` | Nullable; if present, must be non-negative |
| `avg_comments` | `BIGINT` | Nullable; if present, must be non-negative |
| `engagement_rate` | `NUMERIC(6,3)` | Nullable; if present, must be between `0.000` and `100.000` |
| `metrics_source` | `VARCHAR(100)` | Nullable |
| `metrics_verified_at` | `TIMESTAMPTZ` | Nullable |
| `metrics_notes` | `TEXT` | Nullable |
| `general_notes` | `TEXT` | Nullable |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### `brand_influencers`

| Column | Type | Nullability and default |
|---|---|---|
| `id` | `UUID` | `NOT NULL DEFAULT gen_random_uuid()`; primary key |
| `organization_id` | `UUID` | `NOT NULL`; references `organizations(id)` with `ON DELETE CASCADE` |
| `brand_id` | `UUID` | `NOT NULL`; composite reference to `brands` |
| `influencer_id` | `UUID` | `NOT NULL`; composite reference to `influencers` |
| `fit_score` | `INT` | Nullable; if present, between `1` and `100` |
| `fit_rationale` | `TEXT` | Nullable |
| `internal_notes` | `TEXT` | Nullable |
| `status` | `public.brand_influencer_status` | `NOT NULL DEFAULT 'active'` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### `campaigns`

| Column | Type | Nullability and default |
|---|---|---|
| `id` | `UUID` | `NOT NULL DEFAULT gen_random_uuid()`; primary key |
| `organization_id` | `UUID` | `NOT NULL`; references `organizations(id)` with `ON DELETE CASCADE` |
| `brand_id` | `UUID` | `NOT NULL`; composite reference to `brands` with `ON DELETE CASCADE` |
| `name` | `VARCHAR(255)` | `NOT NULL` |
| `description` | `TEXT` | Nullable |
| `status` | `public.campaign_status` | `NOT NULL DEFAULT 'draft'` |
| `budget` | `NUMERIC(12,2)` | Nullable; if present, non-negative |
| `start_date` | `DATE` | Nullable |
| `end_date` | `DATE` | Nullable; cannot precede `start_date` when both are set |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### `outreach_records`

| Column | Type | Nullability and default |
|---|---|---|
| `id` | `UUID` | `NOT NULL DEFAULT gen_random_uuid()`; primary key |
| `organization_id` | `UUID` | `NOT NULL`; references `organizations(id)` with `ON DELETE CASCADE` |
| `brand_id` | `UUID` | `NOT NULL`; must match the referenced brand-creator relationship |
| `influencer_id` | `UUID` | `NOT NULL`; must match the referenced brand-creator relationship |
| `brand_influencer_id` | `UUID` | `NOT NULL`; composite reference to `brand_influencers` with `ON DELETE CASCADE` |
| `campaign_id` | `UUID` | Nullable; composite reference to `campaigns`; only this field is set NULL on campaign deletion |
| `status` | `public.outreach_status` | `NOT NULL DEFAULT 'not_contacted'` |
| `status_updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `status_updated_by` | `UUID` | Nullable; references `auth.users(id)` |
| `next_follow_up_date` | `DATE` | Nullable |
| `notes` | `TEXT` | Nullable |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### `ai_generations`

| Column | Type | Nullability and default |
|---|---|---|
| `id` | `UUID` | `NOT NULL DEFAULT gen_random_uuid()`; primary key |
| `organization_id` | `UUID` | `NOT NULL`; references `organizations(id)` with `ON DELETE CASCADE` |
| `brand_id` | `UUID` | `NOT NULL`; must match the referenced outreach record |
| `influencer_id` | `UUID` | `NOT NULL`; must match the referenced outreach record |
| `outreach_record_id` | `UUID` | `NOT NULL`; composite reference to `outreach_records` with `ON DELETE CASCADE` |
| `provider` | `VARCHAR(100)` | `NOT NULL` |
| `model` | `VARCHAR(100)` | `NOT NULL` |
| `prompt_version` | `VARCHAR(50)` | `NOT NULL` |
| `prompt_inputs` | `JSONB` | `NOT NULL` |
| `raw_output` | `TEXT` | `NOT NULL` |
| `structured_output` | `JSONB` | Nullable |
| `generated_by` | `UUID` | Nullable; references `auth.users(id)` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### `outreach_messages`

| Column | Type | Nullability and default |
|---|---|---|
| `id` | `UUID` | `NOT NULL DEFAULT gen_random_uuid()`; primary key |
| `organization_id` | `UUID` | `NOT NULL`; references `organizations(id)` with `ON DELETE CASCADE` |
| `outreach_record_id` | `UUID` | `NOT NULL`; composite reference to `outreach_records` with `ON DELETE CASCADE` |
| `ai_generation_id` | `UUID` | Nullable; composite reference to `ai_generations`; only this field is set NULL on generation deletion |
| `message_type` | `public.outreach_message_type` | `NOT NULL DEFAULT 'initial_outreach'` |
| `sequence_number` | `INT` | `NOT NULL DEFAULT 1`; must be at least `1` |
| `body` | `TEXT` | `NOT NULL` |
| `status` | `public.message_state` | `NOT NULL DEFAULT 'draft'` |
| `approved_at` | `TIMESTAMPTZ` | Nullable |
| `approved_by` | `UUID` | Nullable; references `auth.users(id)` |
| `sent_at` | `TIMESTAMPTZ` | Nullable |
| `sent_by` | `UUID` | Nullable; references `auth.users(id)` |
| `sent_copy` | `TEXT` | Nullable |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### `import_jobs`

| Column | Type | Nullability and default |
|---|---|---|
| `id` | `UUID` | `NOT NULL DEFAULT gen_random_uuid()`; primary key |
| `organization_id` | `UUID` | `NOT NULL`; references `organizations(id)` with `ON DELETE CASCADE` |
| `brand_id` | `UUID` | Nullable; composite reference to `brands`; only this field is set NULL on brand deletion |
| `file_name` | `VARCHAR(255)` | `NOT NULL` |
| `total_rows` | `INT` | `NOT NULL DEFAULT 0`; non-negative |
| `imported_rows` | `INT` | `NOT NULL DEFAULT 0`; non-negative |
| `duplicate_rows` | `INT` | `NOT NULL DEFAULT 0`; non-negative |
| `error_rows` | `INT` | `NOT NULL DEFAULT 0`; non-negative |
| `status` | `public.import_status` | `NOT NULL DEFAULT 'pending'` |
| `error_log` | `JSONB` | Nullable |
| `imported_by` | `UUID` | Nullable; references `auth.users(id)` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### `audit_logs`

| Column | Type | Nullability and default |
|---|---|---|
| `id` | `UUID` | `NOT NULL DEFAULT gen_random_uuid()`; primary key |
| `organization_id` | `UUID` | `NOT NULL`; references `organizations(id)` with `ON DELETE CASCADE` |
| `actor_id` | `UUID` | Nullable; references `auth.users(id)` |
| `action` | `VARCHAR(100)` | `NOT NULL` |
| `entity_type` | `VARCHAR(100)` | `NOT NULL` |
| `entity_id` | `UUID` | `NOT NULL`; no foreign key is declared |
| `old_values` | `JSONB` | Nullable |
| `new_values` | `JSONB` | Nullable |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

## Key Constraints & Integrity Rules

### Primary and unique keys

Every application table has `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`.

| Table | Additional unique key or index |
|---|---|
| `organizations` | `UNIQUE (slug)` |
| `organization_members` | `UNIQUE (organization_id, user_id)`; partial unique index on `(organization_id) WHERE role = 'admin'` |
| `brands` | `UNIQUE (id, organization_id)`; `UNIQUE (organization_id, slug)` |
| `influencers` | `UNIQUE (id, organization_id)`; `UNIQUE (organization_id, normalized_handle)` |
| `brand_influencers` | `UNIQUE (brand_id, influencer_id)`; `UNIQUE (id, organization_id)`; `UNIQUE (id, organization_id, brand_id, influencer_id)` |
| `campaigns` | `UNIQUE (id, organization_id)`; `UNIQUE (id, organization_id, brand_id)` |
| `outreach_records` | `UNIQUE (brand_id, influencer_id)`; `UNIQUE (id, organization_id)`; `UNIQUE (id, organization_id, brand_id, influencer_id)` |
| `ai_generations` | `UNIQUE (id, organization_id)`; `UNIQUE (id, organization_id, outreach_record_id)` |
| `outreach_messages` | `UNIQUE (outreach_record_id, sequence_number)`; `UNIQUE (id, organization_id)` |
| `import_jobs` | `UNIQUE (id, organization_id)` |
| `audit_logs` | No additional unique key. |

The `organization_members.role` check currently permits only `admin`. Combined with the partial unique index, this means at most one membership row per organization is permitted by the current schema. The index does not itself require an organization to have a membership.

### Foreign-key relationships

All `organization_id` columns reference `organizations(id) ON DELETE CASCADE`.

| Table | Additional foreign keys |
|---|---|
| `organization_members` | `user_id → auth.users(id) ON DELETE CASCADE` |
| `brand_influencers` | `(brand_id, organization_id) → brands(id, organization_id) ON DELETE CASCADE`; `(influencer_id, organization_id) → influencers(id, organization_id) ON DELETE CASCADE` |
| `campaigns` | `(brand_id, organization_id) → brands(id, organization_id) ON DELETE CASCADE` |
| `outreach_records` | `status_updated_by → auth.users(id)`; `(brand_influencer_id, organization_id, brand_id, influencer_id) → brand_influencers(id, organization_id, brand_id, influencer_id) ON DELETE CASCADE`; `(campaign_id, organization_id, brand_id) → campaigns(id, organization_id, brand_id) ON DELETE SET NULL (campaign_id)` |
| `ai_generations` | `(outreach_record_id, organization_id, brand_id, influencer_id) → outreach_records(id, organization_id, brand_id, influencer_id) ON DELETE CASCADE`; `generated_by → auth.users(id)` |
| `outreach_messages` | `(outreach_record_id, organization_id) → outreach_records(id, organization_id) ON DELETE CASCADE`; `(ai_generation_id, organization_id, outreach_record_id) → ai_generations(id, organization_id, outreach_record_id) ON DELETE SET NULL (ai_generation_id)`; `approved_by` and `sent_by → auth.users(id)` |
| `import_jobs` | `(brand_id, organization_id) → brands(id, organization_id) ON DELETE SET NULL (brand_id)`; `imported_by → auth.users(id)` |
| `audit_logs` | `actor_id → auth.users(id)`; `entity_id` has no foreign key. |

Composite foreign keys preserve organization and brand/creator consistency. The campaign and AI-generation delete actions set only their nullable reference column to NULL, preserving the other columns in the composite key.

### Check constraints

- `organizations.slug` and `brands.slug` match `^[a-z0-9-]+$`.
- `influencers.normalized_handle` matches `^[a-z0-9._]{1,30}$`.
- `influencers.follower_count`, `avg_likes`, and `avg_comments` are NULL or non-negative; `engagement_rate` is NULL or between `0.000` and `100.000`.
- `brand_influencers.fit_score` is NULL or between `1` and `100`.
- `campaigns.budget` is NULL or non-negative; `end_date` must not precede `start_date` when both are non-NULL.
- `organization_members.role` is restricted to `admin`.
- `outreach_messages.sequence_number` must be at least `1`.
- `outreach_messages.check_approved_state` requires `approved_at` and `approved_by` when status is `approved`.
- `outreach_messages.check_sent_state` requires `sent_at`, `sent_by`, `sent_copy`, and `approved_at` when status is `sent`.
- `import_jobs.total_rows`, `imported_rows`, `duplicate_rows`, and `error_rows` must be non-negative.

### Enum values

| PostgreSQL enum | Values |
|---|---|
| `public.outreach_status` | `not_contacted`, `draft_ready`, `sent`, `seen`, `replied`, `interested`, `not_interested`, `follow_up_needed`, `collaborating` |
| `public.outreach_message_type` | `initial_outreach`, `follow_up` |
| `public.message_state` | `draft`, `approved`, `sent` |
| `public.brand_influencer_status` | `active`, `vetted`, `on_hold`, `archived` |
| `public.campaign_status` | `draft`, `active`, `paused`, `completed` |
| `public.import_status` | `pending`, `processing`, `completed`, `failed` |

## Database Triggers & State Enforcement

| Trigger | Table | Purpose |
|---|---|---|
| `validate_outreach_message_lifecycle_trigger` | `outreach_messages` | Forces inserts to start as `draft`, enforces `draft → approved → sent`, locks `body` after approval, sets `approved_by`/`approved_at` and `sent_by`/`sent_at` from `auth.uid()`, and blocks updates/deletes on `sent` messages. |
| `enforce_outreach_status_actor_trigger` | `outreach_records` | Requires `auth.uid()` on status changes and assigns `status_updated_at` and `status_updated_by` server-side. |
| `audit_outreach_status_trigger` | `outreach_records` | Appends `outreach_status_change` entries to `audit_logs` on every status change. |
| `set_*_updated_at` | Mutable tables | Automatically updates `updated_at` on `UPDATE`. |

## Row-Level Security & Privileges

- **RLS across all 11 tables:** Every business table enables Row-Level Security using `public.is_org_admin(organization_id)` (`STABLE SECURITY DEFINER`), which verifies `organization_members` for `user_id = auth.uid()` and `role = 'admin'`.
- **Anonymous access revoked:** `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, PUBLIC`.
- **Append-only / read-only tables:** `organization_members` and `audit_logs` grant `SELECT` only to `authenticated`; `ai_generations` grants `SELECT, INSERT` only to `authenticated`.
- **Public showcase RPC:** `public.get_public_showcase_data()` is a `SECURITY DEFINER` function granted to `anon` and `authenticated`, scoped to `organizations.slug = 'cogniflow-agency'`.
