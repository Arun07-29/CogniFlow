<div align="center">

<img src="./docs/assets/cogniflow-hero.svg" alt="CogniFlow — Influencer Relationship Management & Outreach Platform" width="100%" />

<br /><br />

<a href="#technology-stack"><img src="https://img.shields.io/badge/Next.js-16.4.5-000000?style=for-the-badge&logo=nextdotjs&logoColor=FFFFFF&labelColor=141414" alt="Next.js 16.4.5" /></a>
<a href="#technology-stack"><img src="https://img.shields.io/badge/React-19.3.0-141414?style=for-the-badge&logo=react&logoColor=61DAFB&labelColor=141414" alt="React 19.3.0" /></a>
<a href="#technology-stack"><img src="https://img.shields.io/badge/Supabase-PostgreSQL_RLS-2BEE34?style=for-the-badge&logo=supabase&logoColor=3ECF8E&labelColor=141414" alt="Supabase PostgreSQL RLS" /></a>
<a href="#ai-providers-and-routing"><img src="https://img.shields.io/badge/AI_Routing-Gemini_%7C_Groq_%7C_Ollama-2BEE34?style=for-the-badge&labelColor=141414" alt="AI Routing" /></a>
<a href="./SECURITY.md"><img src="https://img.shields.io/badge/Security-Policy-2BEE34?style=for-the-badge&labelColor=141414" alt="Security Policy" /></a>

<br />

[Architecture](#architecture) · [Database](#1-database-architecture-overview) · [Capabilities](#main-product-capabilities) · [Security](#authentication-and-database-security) · [Local Setup](#prerequisites-and-local-setup) · [Deployment](#vercel-deployment)

</div>

<br />

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Overview & Status

**CogniFlow** is an influencer relationship-management and outreach application for brand and agency teams. It provides a private administrator workspace for organizing creator profiles, brand relationships, campaigns, and manually managed outreach, alongside an unauthenticated progress showcase.

> [!NOTE]
> **Repository status:** This repository contains a substantial application implementation and automated tests. The project owner describes the application as deployed, but the live deployment and its configuration are outside this repository and have not been independently verified here. No open-source license is currently declared.

> [!WARNING]
> **Public showcase privacy notice:** The `/showcase` route is intentionally callable without authentication. Its current database RPC (`get_public_showcase_data()`) includes individual creator names, Instagram handles, profile URLs, brand associations, and individual outreach statuses and dates, in addition to aggregate metrics. **Do not treat it as an aggregate-only or private view.** Confirm authorization and consent for this information before exposing a deployment or using real data.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Technology Stack

<div align="center">

<table>
  <tr>
    <td align="center" width="115">
      <img src="./docs/assets/logos/nextjs.svg" width="36" height="36" alt="Next.js" /><br />
      <sub><strong>Next.js 16</strong></sub>
    </td>
    <td align="center" width="115">
      <img src="./docs/assets/logos/react.svg" width="36" height="36" alt="React" /><br />
      <sub><strong>React 19</strong></sub>
    </td>
    <td align="center" width="115">
      <img src="./docs/assets/logos/typescript.svg" width="36" height="36" alt="TypeScript" /><br />
      <sub><strong>TypeScript 5</strong></sub>
    </td>
    <td align="center" width="115">
      <img src="./docs/assets/logos/tailwindcss.svg" width="36" height="36" alt="Tailwind CSS" /><br />
      <sub><strong>Tailwind CSS 4</strong></sub>
    </td>
    <td align="center" width="115">
      <img src="./docs/assets/logos/supabase.svg" width="36" height="36" alt="Supabase" /><br />
      <sub><strong>Supabase SSR</strong></sub>
    </td>
    <td align="center" width="115">
      <img src="./docs/assets/logos/postgresql.svg" width="36" height="36" alt="PostgreSQL" /><br />
      <sub><strong>PostgreSQL</strong></sub>
    </td>
    <td align="center" width="115">
      <img src="./docs/assets/logos/gemini.svg" width="36" height="36" alt="Google Gemini" /><br />
      <sub><strong>Gemini AI</strong></sub>
    </td>
    <td align="center" width="115">
      <img src="./docs/assets/logos/nodejs.svg" width="36" height="36" alt="Node.js" /><br />
      <sub><strong>Node.js 20.9+</strong></sub>
    </td>
  </tr>
</table>

</div>

| Area | Implementation |
|---|---|
| **Web framework** | Next.js 16 App Router (`next@16.4.5`) |
| **UI** | React 19 (`19.3.0`), TypeScript (`^5`), Tailwind CSS 4 (`^4`) |
| **Components & icons** | Base UI primitives (`@base-ui/react`), shadcn component setup, Lucide React |
| **Server-side data & auth** | Supabase SSR (`@supabase/ssr`) and Supabase JavaScript client (`@supabase/supabase-js`) |
| **Database** | Supabase-hosted PostgreSQL with RLS, SQL migrations, and database functions |
| **Spreadsheet import** | ExcelJS (`exceljs@4.4.0`); `.xlsx` only (5 MB max) |
| **Tests** | Node.js built-in test runner (`node --test tests/**/*.test.mjs`) |

Dependency versions are declared in [`package.json`](./package.json) and locked in [`package-lock.json`](./package-lock.json).

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Architecture

The Next.js App Router is the web application and server layer; there is no separate backend service in this repository.

1. The browser submits login and application mutations to Next.js server actions.
2. The server uses a cookie-aware Supabase client to authenticate the user and read or update PostgreSQL records.
3. The dashboard layout and server actions verify administrator membership. PostgreSQL RLS independently scopes private table access by organization.
4. AI generation runs on the server. It builds prompts from selected application records, calls the configured provider, validates the response, and stores generation provenance. It does not approve or send a message automatically.
5. The public `/showcase` page calls `get_public_showcase_data()` using the Supabase publishable key. The function is granted to anonymous callers; its returned data is therefore public, regardless of which fields the page chooses to render.

### 1. Database Architecture Overview

All 11 business tables reside in the `public` PostgreSQL schema (`supabase/migrations/20261111000000_init_cogniflow_v4_2.sql`), scoped by `organization_id` with Row-Level Security (`public.is_org_admin(organization_id)`). In the diagram below, `AUTH_USERS` represents Supabase's `auth.users` table.

```mermaid
erDiagram
    AUTH_USERS ||--o{ organization_members : "authenticates"
    organizations ||--o| organization_members : "has single admin"
    organizations ||--o{ brands : "owns"
    organizations ||--o{ influencers : "catalogs"
    organizations ||--o{ import_jobs : "tracks"
    organizations ||--o{ audit_logs : "records"

    brands ||--o{ brand_influencers : "assigns"
    influencers ||--o{ brand_influencers : "assigned to"
    brands ||--o{ campaigns : "runs"
    brands |o--o{ import_jobs : "targets"

    brand_influencers ||--o| outreach_records : "tracks 1 per pair"
    campaigns |o--o{ outreach_records : "groups"

    outreach_records ||--o{ ai_generations : "audits AI drafts"
    outreach_records ||--o{ outreach_messages : "contains"
    ai_generations |o--o{ outreach_messages : "originates"
```

### 2. Overall System Architecture

```mermaid
flowchart TB
    classDef clientNode fill:#141414,stroke:#303030,color:#F0F0F0,stroke-width:1.5px
    classDef serverNode fill:#0A0A0A,stroke:#2BEE34,color:#F0F0F0,stroke-width:1.5px
    classDef dbNode fill:#071A08,stroke:#2BEE34,color:#F0F0F0,stroke-width:1.5px
    classDef aiNode fill:#141414,stroke:#2BEE34,color:#F0F0F0,stroke-width:1.2px

    subgraph Browser["Browser — React 19 & Next.js App Router UI"]
        UI_Private["Admin Workspace: /(dashboard)/* & /login"]:::clientNode
        UI_Public["Public Showcase: /showcase"]:::clientNode
    end

    subgraph NextServer["Next.js 16 Server Layer — App Router"]
        Proxy["Request Proxy (proxy.ts)"]:::serverNode
        AuthGuard["Session & Admin Check (lib/auth.ts)"]:::serverNode
        Actions["Server Actions (lib/actions/* & ExcelJS .xlsx import)"]:::serverNode
        SupabaseSSR["Supabase SSR Client (lib/supabase/server.ts)"]:::serverNode
        AIRouter["AI Prompt Builder & Provider Router (lib/ai/*)"]:::serverNode
    end

    subgraph Supabase["Supabase Platform"]
        SupaAuth["Supabase Auth"]:::dbNode
        RLS["PostgreSQL RLS (is_org_admin)"]:::dbNode
        Postgres["PostgreSQL (11 public.* tables, triggers, & get_public_showcase_data RPC)"]:::dbNode
    end

    subgraph AIProviders["AI Providers — Server-Side Only"]
        Gemini["Google Gemini (Primary)"]:::aiNode
        Groq["Groq (Auto Fallback)"]:::aiNode
        OptionalCloud["OpenAI / Anthropic (Optional Explicit)"]:::aiNode
        Ollama["Local Ollama (Local Dev Only, Disabled on Vercel)"]:::aiNode
    end

    UI_Private -->|"Page requests & Server Action mutations"| Proxy
    UI_Public -->|"Unauthenticated page request"| Proxy
    Proxy -->|"Refresh cookies & guard routes"| AuthGuard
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

<details>
<summary><strong>Repository Code Areas</strong> — App Router, components, actions, AI, Supabase, migrations, and tests</summary>

| Directory | Responsibility |
|---|---|
| [`app/`](./app/) | App Router pages, layouts, loading states, and route groups (`(dashboard)`, `login`, `showcase`). |
| [`components/`](./components/) | Reusable layout, dashboard, and UI components. |
| [`lib/actions/`](./lib/actions/) | Server Actions for auth, workspace, brands, influencers, campaigns, outreach, AI studio, and Excel import. |
| [`lib/ai/`](./lib/ai/) | Grounded prompt builder (`prompt-builder.ts`) and provider router (`providers.ts`). |
| [`lib/supabase/`](./lib/supabase/) | Cookie-aware SSR (`server.ts`) and browser (`client.ts`) Supabase clients. |
| [`supabase/migrations/`](./supabase/migrations/) | PostgreSQL schema, triggers, RLS policies, and RPC migrations. |
| [`tests/`](./tests/) | Node-based test suites (`node --test`). |
| [`docs/`](./docs/) | Product, engineering documentation, and visual assets (`docs/assets/`). |

</details>

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Main Product Capabilities

- **Administrator sign-in & workspace scoping** — Organization-scoped access with `cogniflow_active_brand` workspace switching.
- **Brand & campaign management** — Brand voice guidelines, collaboration terms, and campaign tracking (`draft`, `active`, `paused`, `completed`).
- **Influencer roster & `.xlsx` import** — Agency-wide creator catalog deduplicated by `normalized_handle`, multi-brand assignments, filtering, and ExcelJS `.xlsx` import.
- **Outreach pipeline & message lifecycle** — 9-stage pipeline tracking (`not_contacted`, `draft_ready`, `sent`, `seen`, `replied`, `interested`, `not_interested`, `follow_up_needed`, `collaborating`) and human-controlled `draft → approved → sent` message lifecycle.
- **AI-assisted outreach drafting** — Grounded prompt generation with provider/model provenance stored in `ai_generations`.
- **Dashboard analytics & public showcase** — Server-computed KPIs, conversion rates, follow-ups, and an unauthenticated `/showcase` view.

> Instagram outreach is tracked by administrators; this application does not send Instagram messages automatically. The product documentation describes manual creator entry and imports rather than scraping.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Authentication and Database Security

Supabase Auth issues the application session. The application checks that a signed-in user has the administrator role (`role = 'admin'`) in `organization_members`, while database row-level security applies organization-scoped policies (`public.is_org_admin(organization_id)`). The migrations also define database constraints and `SECURITY DEFINER` triggers for relational integrity, outreach status actor enforcement, outreach status auditing (`audit_logs`), and `outreach_messages` lifecycle immutability.

These are implementation details, not a claim of a completed independent security assessment. In particular:

- The public showcase RPC (`get_public_showcase_data()`) is a `SECURITY DEFINER` function granted to the `anon` role. Review its output and the underlying migration before putting real creator or outreach information on a public deployment.
- The database provisioning script (`supabase/seed_admin_provisioning.sql`) is intended for trusted administrative use. Review it before running it in any environment.
- Never expose a Supabase service-role key or AI provider key to browser code, commit one to Git, or use one as a `NEXT_PUBLIC_` variable.
- The repository includes an operational data-reset SQL script (`supabase/reset_operational_data.sql`). Read its effects carefully; it contains deletion operations.

See [`supabase/migrations/`](./supabase/migrations/) for the database implementation and [`SECURITY.md`](./SECURITY.md) for reporting guidance.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Public Showcase Data

The `/showcase` route renders aggregate metrics and public directory/distribution views. The current `get_public_showcase_data()` RPC response (scoped to `slug = 'cogniflow-agency'`) includes:

- Creator names, Instagram handles, profile URLs, brand names, and addition dates (`influencer_directory`).
- Outreach record identifiers, creator and brand names, handles, profile URLs, statuses, and status dates (`outreach_items`).
- Aggregate brand, campaign, pipeline, and date-wise progress metrics (`brand_breakdowns`, `pipeline_summary`, `campaign_progress`, `date_wise_progress`, `date_wise_brand_progress`).

This output is available to unauthenticated callers with the public Supabase key. Do not populate the production organization with information that is not approved for public disclosure. Consider this behavior when assessing privacy, client approval, and public portfolio use.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## AI Providers and Routing

Automatic routing (`auto` mode) uses **Google Gemini** as the primary provider and **Groq** as its single automatic fallback. The implementation allows fallback for selected provider availability, rate-limit, network, or 5xx failures; it does **not** fall back for authentication failures, invalid requests, or safety refusals. **OpenAI** and **Anthropic** are optional explicit provider selections. **Ollama** is intended for local development only and is strictly disabled in Vercel deployments.

Provider calls use server-side environment variables. Provider availability and model options are implemented in [`lib/ai/providers.ts`](./lib/ai/providers.ts); model defaults can change with future code updates.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Excel Import

The server-side import accepts **`.xlsx` workbooks up to 5 MB** (`5 * 1024 * 1024` bytes), parses worksheets and headers via `ExcelJS`, previews and validates rows (`inspectExcelImportAction`), and then applies supported creator, brand-assignment, and outreach data after explicit administrator confirmation (`executeExcelImportAction`).

- **CSV import is not implemented** by the current upload action.
- Import runs are recorded in `public.import_jobs`.
- See [`lib/actions/excel-import.ts`](./lib/actions/excel-import.ts) and [`lib/excel-import.ts`](./lib/excel-import.ts).

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Prerequisites and Local Setup

### Prerequisites

- **Node.js 20.9 or later** (declared minimum for the installed Next.js package).
- **npm**.
- A **Supabase project** for application authentication and PostgreSQL.
- **Gemini** and **Groq** API credentials if AI generation is required.

### Local Setup

1. Clone the repository and install the locked dependencies:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to `.env.local` and fill in the required values for your own Supabase project. Do not commit `.env.local`.

3. Set up the database as described in [Supabase Setup](#supabase-setup) before using authenticated application features.

4. Start the development server:

   ```bash
   npm run dev
   ```

   The development server is normally available at `http://localhost:3000`.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Environment Variables

The names below are based on current source usage. Do not put secret values in documentation, browser code, or Git.

| Variable | Required for | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Application data / auth | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Application data / auth | Publishable client key; source also supports legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Not a service-role key. |
| `GEMINI_API_KEY` | Gemini primary AI provider | Server-side secret. |
| `GROQ_API_KEY` | Automatic AI fallback | Server-side secret. |
| `GEMINI_MODEL` | Optional Gemini selection | Overrides the source default when supported. |
| `GROQ_MODEL` | Optional Groq selection | Overrides the source default when supported. |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Optional explicit OpenAI provider | Server-side secret and optional model selection. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Optional explicit Anthropic provider | Server-side secret and optional model selection. |
| `OLLAMA_ENABLED`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | Optional local Ollama | Local development only; Ollama is disabled on Vercel. |

The Supabase URL and publishable/legacy anon key are used by the browser client and are not privileged credentials. Do not expose service-role keys or provider keys.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Supabase Setup

1. Create a Supabase project and configure its Auth settings for the intended administrator sign-in flow.
2. Review and apply the SQL migrations in [`supabase/migrations/`](./supabase/migrations/) in timestamp order using a trusted database-administration workflow.
3. Review [`supabase/seed_admin_provisioning.sql`](./supabase/seed_admin_provisioning.sql) before using it. It is an administrative provisioning script, not a public self-registration flow.
4. Do not run [`supabase/reset_operational_data.sql`](./supabase/reset_operational_data.sql) unless you have reviewed its delete operations and confirmed the target database and intended scope.

This repository does not include a Supabase CLI project configuration. Migration application and live database setup must be validated by the project operator; no database commands are run by the application setup instructions above.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Development and Validation

```bash
npm run dev
npm run lint
npm test
npx tsc --noEmit --incremental false
npm run build
npm start
```

`npm run build` creates Next.js build output. Run it in an environment configured for the application; build behavior with missing external service configuration has not been established here.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Vercel Deployment

The repository has no `vercel.json` or deployment workflow; Vercel can use its standard Next.js project integration. Before deploying:

1. Review and apply the intended database migrations and trusted administrator provisioning in Supabase.
2. Import the repository into the desired Vercel project.
3. Configure the Supabase public client variables and server-side AI provider variables in the appropriate Vercel environments. Do not configure service-role keys as public variables.
4. Build and verify the deployment with the project's actual environment settings.
5. Review the public showcase RPC output and obtain the necessary approvals before enabling public access to real data.

This repository does not automate production deployment.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Known Limitations and Release Considerations

- Provisioning is administrator-focused; the schema and documentation describe a single administrator per organization (`uq_one_admin_per_organization`).
- The public showcase RPC returns identifiable creator details and individual outreach status information.
- Spreadsheet upload supports `.xlsx`, not CSV, with a 5 MB upload limit.
- AI availability depends on separately configured provider credentials; Ollama is not available on Vercel.
- Live Supabase and Vercel configuration are external to this repository.
- No license is included. No permission or ownership claim is made for bundled brand or third-party assets. Obtain owner approval before public reuse or publication.

## License and Contributions

No license has been selected in this repository. Until the owner makes and records a licensing decision, do not assume that the code or bundled assets are licensed for reuse. Before contributing or distributing, confirm the applicable rights with the repository owner.
