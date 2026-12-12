# CogniFlow

CogniFlow is an influencer relationship-management and outreach application for brand and agency teams. It provides a private administrator workspace for organizing creator profiles, brand relationships, campaigns, and manually managed outreach, alongside an unauthenticated progress showcase.

> **Public showcase privacy notice:** the showcase is intentionally callable without authentication. Its current database RPC includes individual creator names, Instagram handles, profile URLs, brand associations, and individual outreach statuses and dates, in addition to aggregate metrics. Do not treat it as an aggregate-only or private view. Confirm authorization and consent for this information before exposing a deployment or using real data.

## Status

This repository contains a substantial application implementation and automated tests. The project owner describes the application as deployed, but the live deployment and its configuration are outside this repository and have not been independently verified here. No open-source license is currently declared.

## Features

- Administrator sign-in and organization-scoped workspace access.
- Brand and campaign management.
- Influencer roster management, filtering, and `.xlsx` import.
- Outreach pipeline tracking and a human-controlled draft, approval, and sent-message lifecycle.
- AI-assisted outreach drafting with provider provenance.
- Dashboard analytics and a public progress showcase.

Instagram outreach is tracked by administrators; this application does not send Instagram messages automatically. The product documentation describes manual creator entry and imports rather than scraping.

## Technology

| Area | Implementation |
|---|---|
| Web framework | Next.js 16 App Router |
| UI | React 19, TypeScript, Tailwind CSS 4 |
| Components and icons | Base UI primitives, shadcn component setup, Lucide React |
| Server-side data and authentication | Supabase SSR and Supabase JavaScript client |
| Database | Supabase-hosted PostgreSQL with RLS, SQL migrations, and database functions |
| Spreadsheet import | ExcelJS; `.xlsx` only |
| Tests | Node.js built-in test runner |

Dependency versions are declared in [`package.json`](./package.json) and locked in [`package-lock.json`](./package-lock.json).

## Architecture

The Next.js App Router is the web application and server layer; there is no separate backend service in this repository.

1. The browser submits login and application mutations to Next.js server actions.
2. The server uses a cookie-aware Supabase client to authenticate the user and read or update PostgreSQL records.
3. The dashboard layout and server actions verify administrator membership. PostgreSQL RLS independently scopes private table access by organization.
4. AI generation runs on the server. It builds prompts from selected application records, calls the configured provider, validates the response, and stores generation provenance. It does not approve or send a message automatically.
5. The public `/showcase` page calls `get_public_showcase_data()` using the Supabase publishable key. The function is granted to anonymous callers; its returned data is therefore public, regardless of which fields the page chooses to render.

The main code areas are:

- [`app/`](./app/) — App Router pages, layouts, loading states, and route groups.
- [`components/`](./components/) — reusable layout, dashboard, and UI components.
- [`lib/actions/`](./lib/actions/) — server actions for application operations.
- [`lib/ai/`](./lib/ai/) and [`lib/supabase/`](./lib/supabase/) — provider and database integrations.
- [`supabase/migrations/`](./supabase/migrations/) — PostgreSQL schema and function migrations.
- [`tests/`](./tests/) — Node-based tests.
- [`docs/`](./docs/) — product and engineering documentation.

### 1. Database Architecture Overview

All 11 business tables live in the `public` PostgreSQL schema, scoped by `organization_id` with Row-Level Security (RLS) via `public.is_org_admin(organization_id)` and linked to `auth.users` for administrator authentication.

```mermaid
erDiagram
    auth_users["auth.users"] ||--o{ organization_members : "authenticates"
    organizations ||--o| organization_members : "has single admin"
    organizations ||--o{ brands : "owns"
    organizations ||--o{ influencers : "catalogs"
    organizations ||--o{ import_jobs : "tracks"
    organizations ||--o{ audit_logs : "records"

    brands ||--o{ brand_influencers : "assigns"
    influencers ||--o{ brand_influencers : "assigned to"
    brands ||--o{ campaigns : "runs"
    brands |o--o{ import_jobs : "targets (optional)"

    brand_influencers ||--o| outreach_records : "tracks (1 per pair)"
    campaigns |o--o{ outreach_records : "groups (optional)"

    outreach_records ||--o{ ai_generations : "audits AI drafts"
    outreach_records ||--o{ outreach_messages : "contains"
    ai_generations |o--o{ outreach_messages : "originates (optional)"
```

### 2. Overall System Architecture

```mermaid
flowchart TB
    subgraph Browser["Browser (React 19 + Next.js App Router UI)"]
        UI_Private["Admin Workspace (/(dashboard)/*, /login)"]
        UI_Public["Public Showcase (/showcase)"]
    end

    subgraph NextServer["Next.js 16 Server Layer (App Router)"]
        Proxy["Request Proxy (proxy.ts)"]
        AuthGuard["Session & Admin Check (lib/auth.ts)"]
        Actions["Server Actions (lib/actions/* & ExcelJS .xlsx import)"]
        SupabaseSSR["Supabase SSR Client (lib/supabase/server.ts)"]
        AIRouter["AI Prompt Builder & Provider Router (lib/ai/*)"]
    end

    subgraph Supabase["Supabase"]
        SupaAuth["Supabase Auth"]
        RLS["PostgreSQL RLS (is_org_admin)"]
        Postgres["PostgreSQL (11 public.* tables, triggers, & get_public_showcase_data RPC)"]
    end

    subgraph AIProviders["AI Providers (Server-Side Only)"]
        Gemini["Google Gemini (Primary)"]
        Groq["Groq (Auto Fallback)"]
        OptionalCloud["OpenAI / Anthropic (Optional Explicit)"]
        Ollama["Local Ollama (Local Dev Only, Disabled on Vercel)"]
    end

    UI_Private -->|"Page requests & Server Action mutations"| Proxy
    UI_Public -->|"Unauthenticated page request"| Proxy
    Proxy -->|"Refresh session cookies & guard routes"| AuthGuard
    Proxy -->|"Allow /showcase"| UI_Public

    AuthGuard -->|"Verify user & admin role"| SupabaseSSR
    UI_Private -->|"Invoke mutations"| Actions
    Actions -->|"Authorize admin"| AuthGuard
    Actions -->|"Read / write scoped data"| SupabaseSSR
    UI_Public -->|"Call public RPC"| SupabaseSSR

    SupabaseSSR -->|"Session & JWT"| SupaAuth
    SupabaseSSR -->|"Scoped SQL"| RLS
    RLS --> Postgres
    SupabaseSSR -->|"Anon key RPC"| Postgres

    Actions -->|"Generate outreach draft"| AIRouter
    AIRouter -->|"Primary"| Gemini
    AIRouter -->|"Fallback on availability errors"| Groq
    AIRouter -->|"Explicit selection"| OptionalCloud
    AIRouter -->|"Localhost HTTP (non-Vercel)"| Ollama
    AIRouter -->|"Persist prompt & output provenance"| SupabaseSSR
```

## Authentication and database security

Supabase Auth issues the application session. The application checks that a signed-in user has the administrator role for an organization, while database row-level security applies organization-scoped policies. The migrations also define database constraints and triggers for relational integrity, outreach status auditing, and message lifecycle rules.

These are implementation details, not a claim of a completed independent security assessment. In particular:

- The public showcase RPC is a `SECURITY DEFINER` function granted to the `anon` role. Review its output and the underlying migration before putting real creator or outreach information on a public deployment.
- The database provisioning script is intended for trusted administrative use. Review it before running it in any environment.
- Never expose a Supabase service-role key or AI provider key to browser code, commit one to Git, or use one as a `NEXT_PUBLIC_` variable.
- The repository includes an operational data-reset SQL script. Read its effects carefully; it contains deletion operations.

See [`supabase/migrations/`](./supabase/migrations/) for the database implementation and [`SECURITY.md`](./SECURITY.md) for reporting guidance.

## Public showcase data

The showcase renders aggregate metrics and public directory/distribution views. The current RPC response includes:

- Creator names, Instagram handles, profile URLs, brand names, and addition dates.
- Outreach record identifiers, creator and brand names, handles, profile URLs, statuses, and status dates.
- Aggregate brand, campaign, and pipeline metrics.

This output is available to unauthenticated callers with the public Supabase key. Do not populate the production organization with information that is not approved for public disclosure. Consider this behavior when assessing privacy, client approval, and public portfolio use.

## AI providers

Automatic routing uses Google Gemini as the primary provider and Groq as its fallback. The implementation allows fallback for selected provider availability failures; it does not fall back for authentication failures or safety refusals. OpenAI and Anthropic are optional explicit provider selections. Ollama is intended for local use and is disabled in Vercel deployments.

Provider calls use server-side environment variables. Provider availability and model options are implemented in [`lib/ai/providers.ts`](./lib/ai/providers.ts); model defaults can change with future code updates.

## Excel import

The server-side import accepts `.xlsx` workbooks up to 5 MB, parses worksheets and headers, previews and validates rows, and then applies supported creator and outreach data. CSV import is **not** implemented by the current upload action. See [`lib/actions/excel-import.ts`](./lib/actions/excel-import.ts) and [`lib/excel-import.ts`](./lib/excel-import.ts).

## Prerequisites

- Node.js **20.9 or later** (the installed Next.js package declares this minimum).
- npm.
- A Supabase project for application authentication and PostgreSQL.
- Gemini and Groq API credentials if AI generation is required.

## Local setup

1. Clone the repository and install the locked dependencies:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to `.env.local` and fill in the required values for your own Supabase project. Do not commit `.env.local`.

3. Set up the database as described below before using authenticated application features.

4. Start the development server:

   ```bash
   npm run dev
   ```

The development server is normally available at `http://localhost:3000`.

### Environment variables

The names below are based on current source usage. Do not put secret values in documentation, browser code, or Git.

| Variable | Required for | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Application data/auth | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Application data/auth | Publishable client key; source also supports the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` name. This is not a service-role key. |
| `GEMINI_API_KEY` | Gemini primary AI provider | Server-side secret. |
| `GROQ_API_KEY` | Automatic AI fallback | Server-side secret. |
| `GEMINI_MODEL` | Optional Gemini selection | Overrides the source default when supported. |
| `GROQ_MODEL` | Optional Groq selection | Overrides the source default when supported. |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Optional explicit OpenAI provider | Server-side secret and optional model selection. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Optional explicit Anthropic provider | Server-side secret and optional model selection. |
| `OLLAMA_ENABLED`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | Optional local Ollama | Local development only; Ollama is disabled on Vercel. |

The Supabase URL and publishable/legacy anon key are used by the browser client and are not privileged credentials. Do not expose service-role keys or provider keys.

### Supabase setup

1. Create a Supabase project and configure its Auth settings for the intended administrator sign-in flow.
2. Review and apply the SQL migrations in [`supabase/migrations/`](./supabase/migrations/) in timestamp order using a trusted database-administration workflow.
3. Review [`supabase/seed_admin_provisioning.sql`](./supabase/seed_admin_provisioning.sql) before using it. It is an administrative provisioning script, not a public self-registration flow.
4. Do not run [`supabase/reset_operational_data.sql`](./supabase/reset_operational_data.sql) unless you have reviewed its delete operations and confirmed the target database and intended scope.

This repository does not include a Supabase CLI project configuration. Migration application and live database setup must be validated by the project operator; no database commands are run by the application setup instructions above.

## Development and validation

```bash
npm run dev
npm run lint
npm test
npx tsc --noEmit --incremental false
npm run build
npm start
```

`npm run build` creates Next.js build output. Run it in an environment configured for the application; build behavior with missing external service configuration has not been established here.

## Vercel deployment

The repository has no `vercel.json` or deployment workflow; Vercel can use its standard Next.js project integration. Before deploying:

1. Review and apply the intended database migrations and trusted administrator provisioning in Supabase.
2. Import the repository into the desired Vercel project.
3. Configure the Supabase public client variables and server-side AI provider variables in the appropriate Vercel environments. Do not configure service-role keys as public variables.
4. Build and verify the deployment with the project’s actual environment settings.
5. Review the public showcase RPC output and obtain the necessary approvals before enabling public access to real data.

This repository does not automate production deployment.

## Known limitations and release considerations

- Provisioning is administrator-focused; the schema and documentation describe a single administrator per organization.
- The public showcase RPC returns identifiable creator details and individual outreach status information.
- Spreadsheet upload supports `.xlsx`, not CSV, with a 5 MB upload limit.
- AI availability depends on separately configured provider credentials; Ollama is not available on Vercel.
- Live Supabase and Vercel configuration are external to this repository.
- No license is included. No permission or ownership claim is made for bundled brand or third-party assets. Obtain owner approval before public reuse or publication.

## License and contributions

No license has been selected in this repository. Until the owner makes and records a licensing decision, do not assume that the code or bundled assets are licensed for reuse. Before contributing or distributing, confirm the applicable rights with the repository owner.
