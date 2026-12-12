<div align="center">

<img src="./docs/assets/cogniflow-hero.svg" alt="CogniFlow — Influencer Relationship Management & Outreach Platform" width="100%" />

<br /><br />

<a href="#technology-stack"><img src="https://img.shields.io/badge/Next.js-16.4.5-000000?style=for-the-badge&logo=nextdotjs&logoColor=FFFFFF&labelColor=141414" alt="Next.js 16.4.5" /></a>
<a href="#technology-stack"><img src="https://img.shields.io/badge/React-19.3.0-141414?style=for-the-badge&logo=react&logoColor=61DAFB&labelColor=141414" alt="React 19.3.0" /></a>
<a href="#technology-stack"><img src="https://img.shields.io/badge/Supabase-PostgreSQL_RLS-2BEE34?style=for-the-badge&logo=supabase&logoColor=3ECF8E&labelColor=141414" alt="Supabase PostgreSQL RLS" /></a>
<a href="#ai-providers-and-routing"><img src="https://img.shields.io/badge/AI_Routing-Gemini_%7C_Groq_%7C_Ollama-2BEE34?style=for-the-badge&labelColor=141414" alt="AI routing" /></a>
<a href="./SECURITY.md"><img src="https://img.shields.io/badge/Security-Policy-2BEE34?style=for-the-badge&labelColor=141414" alt="Security policy" /></a>

<br />

**Discover creators. Manage relationships. Coordinate outreach.**

[Architecture](#architecture) · [Database](#database-architecture-overview) · [Capabilities](#main-product-capabilities) · [Security](#authentication-and-database-security) · [Local setup](#prerequisites-and-local-setup) · [Deployment](#vercel-deployment)

</div>

<br />

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Overview

**CogniFlow** is an influencer relationship-management and outreach application for brand and agency teams. It brings creator profiles, brand relationships, campaigns, and manually managed outreach into one administrator workspace, with a separate public progress showcase.

The application is designed around a human-controlled workflow: administrators manage creator relationships and outreach, while AI can assist with drafting messages. AI does not independently approve or send outreach.

> [!WARNING]
> **Public showcase privacy notice**
>
> The `/showcase` route is intentionally accessible without authentication. Its current database RPC, `get_public_showcase_data()`, returns individual creator names, Instagram handles, profile URLs, brand associations, and individual outreach statuses and dates, alongside aggregate metrics.
>
> **This is not an aggregate-only or private view.** Confirm authorization and consent for this information before exposing a deployment or using real creator or client data.

> [!NOTE]
> **Repository status:** This repository contains a substantial application implementation and automated tests. The project owner describes the application as deployed, but the live deployment and its configuration are outside this repository and have not been independently verified here. No open-source license is currently declared.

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
| **Components and icons** | Base UI primitives (`@base-ui/react`), shadcn component setup, Lucide React |
| **Server-side data and authentication** | Supabase SSR (`@supabase/ssr`) and Supabase JavaScript client (`@supabase/supabase-js`) |
| **Database** | Supabase-hosted PostgreSQL with Row-Level Security (RLS), SQL migrations, and database functions |
| **Spreadsheet import** | ExcelJS (`exceljs@4.4.0`); `.xlsx` only, with a 5 MB maximum |
| **Testing** | Node.js built-in test runner (`node --test tests/**/*.test.mjs`) |

Dependency versions are declared in [`package.json`](./package.json) and locked in [`package-lock.json`](./package-lock.json).

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Architecture

The Next.js App Router is both the web application and server layer. There is no separate backend service in this repository.

1. The browser submits login requests and application mutations to Next.js.
2. The server uses a cookie-aware Supabase client to authenticate users and read or update PostgreSQL records.
3. The dashboard layout and server actions verify administrator membership. PostgreSQL RLS independently scopes private table access by organization.
4. AI generation runs on the server. It builds prompts from selected application records, calls the configured provider, validates the response, and stores generation provenance. It does not approve or send a message automatically.
5. The public `/showcase` page calls `get_public_showcase_data()` using the Supabase publishable key. The function is granted to anonymous callers; its returned data is public regardless of which fields the page chooses to render.

### Database Architecture Overview

## Engineering Architecture

CogniFlow follows a **Next.js-first architecture**: the App Router handles the application interface and server-side operations, Supabase provides authentication and the PostgreSQL data layer, and AI providers power human-reviewed message generation.

The system is organized into three architectural layers:

| Layer | Responsibility |
|---|---|
| **Data layer** | Organization-scoped records, relational integrity, RLS and database functions. |
| **Application layer** | Authentication, workspace operations, business logic, imports and AI orchestration. |
| **Presentation layer** | Administrator workspace, creator management and the public showcase. |

---

### 01 — Data Architecture

<sub>POSTGRESQL · RELATIONAL MODEL · ROW-LEVEL SECURITY</sub>

CogniFlow's business data is stored in **11 tables** in the `public` PostgreSQL schema. The initial schema is defined in [`20261111000000_init_cogniflow_v4_2.sql`](./supabase/migrations/20261111000000_init_cogniflow_v4_2.sql).

The model separates agency ownership, brand relationships, creator assignments, outreach activity and AI-generated content.

```mermaid
erDiagram
    AUTH_USERS ||--o{ organization_members : authenticates
    organizations ||--o| organization_members : has_admin
    organizations ||--o{ brands : owns
    organizations ||--o{ influencers : catalogs
    organizations ||--o{ import_jobs : tracks
    organizations ||--o{ audit_logs : records

    brands ||--o{ brand_influencers : assigns
    influencers ||--o{ brand_influencers : assigned_to
    brands ||--o{ campaigns : manages
    brands |o--o{ import_jobs : targets

    brand_influencers ||--o| outreach_records : tracks
    campaigns |o--o{ outreach_records : groups

    outreach_records ||--o{ ai_generations : generates
    outreach_records ||--o{ outreach_messages : contains
    ai_generations |o--o{ outreach_messages : originates
```

<sub>AUTH_USERS represents Supabase's `auth.users` table; it is not one of the 11 public business tables.</sub>

**The data model, by responsibility**

| Domain | Tables | Purpose |
|---|---|---|
| Identity & tenancy | `organizations`, `organization_members` | Agency ownership and administrator membership. |
| Creator management | `brands`, `influencers`, `brand_influencers` | Brand workspaces, creator records and brand assignments. |
| Campaign operations | `campaigns`, `import_jobs` | Campaign organization and spreadsheet-import tracking. |
| Outreach | `outreach_records`, `outreach_messages` | Creator outreach status and message lifecycle. |
| AI & auditing | `ai_generations`, `audit_logs` | AI generation provenance and operational audit history. |

**Data isolation:** Organization-owned records use `organization_id`. PostgreSQL Row-Level Security enforces access through `public.is_org_admin(organization_id)`.

---

### 02 — Application Architecture

<sub>REQUEST FLOW · SERVER OPERATIONS · EXTERNAL SERVICES</sub>

The browser communicates with the Next.js application. Server-side operations use authenticated Supabase clients for private data access, while the public showcase uses its separately exposed RPC.

```mermaid
flowchart TB
    subgraph CLIENT["01 · PRESENTATION"]
        direction LR
        ADMIN["Admin Workspace"]
        SHOWCASE["Public Showcase"]
    end

    subgraph APP["02 · NEXT.JS APPLICATION"]
        direction TB
        PROXY["Request Proxy"]
        AUTH["Session & Admin Authorization"]
        ACTIONS["Server Actions"]
        SUPA_CLIENT["Cookie-aware Supabase Client"]
        IMPORT["ExcelJS Import Pipeline"]
        AI["AI Message Orchestrator"]
    end

    subgraph DATA["03 · SUPABASE DATA PLATFORM"]
        direction TB
        AUTH_SERVICE["Supabase Auth"]
        RLS["PostgreSQL Row-Level Security"]
        DB[("PostgreSQL · 11 Business Tables")]
        RPC["Public Showcase RPC"]
    end

    subgraph PROVIDERS["04 · AI PROVIDERS"]
        direction LR
        GEMINI["Gemini · Primary"]
        GROQ["Groq · Fallback"]
        OPTIONAL["OpenAI / Anthropic"]
        LOCAL["Ollama · Local"]
    end

    ADMIN --> PROXY
    SHOWCASE --> PROXY
    PROXY --> AUTH
    AUTH --> ACTIONS
    ACTIONS --> SUPA_CLIENT
    ACTIONS --> IMPORT
    IMPORT --> SUPA_CLIENT

    SUPA_CLIENT --> AUTH_SERVICE
    SUPA_CLIENT --> RLS
    RLS --> DB

    SHOWCASE -->|"Anonymous public request"| RPC
    RPC --> DB

    ACTIONS --> AI
    AI --> GEMINI
    AI -.->|"Eligible fallback"| GROQ
    AI -.->|"Explicit selection"| OPTIONAL
    AI -.->|"Local development"| LOCAL
    AI -->|"Persist generation provenance"| SUPA_CLIENT
```

**How a typical operation works**

1. **Authenticate** — Supabase Auth establishes the user's session.
2. **Authorize** — application-level checks verify administrator membership.
3. **Execute** — Next.js server actions perform the requested business operation.
4. **Protect** — PostgreSQL RLS independently enforces organization-level data access.
5. **Persist** — the Supabase client reads or writes the relevant records.

**Separate public access path:** The showcase calls `get_public_showcase_data()` through the public Supabase RPC. This is intentionally separate from the administrator authorization flow. Its current response includes identifiable creator and outreach information, so public exposure requires explicit privacy and consent consideration.

**AI execution path:** The AI orchestrator prepares a context-aware prompt, routes the request to the configured provider, and records generation provenance. AI-generated messages remain subject to human review; the system does not independently approve or send them.

---

### 03 — Repository Codebase

<sub>PROJECT STRUCTURE · RESPONSIBILITY MAP</sub>

The repository is organized around application routes, reusable interface components, server-side business logic, integrations and database infrastructure.

```text
CogniFlow/
│
├── app/                         # Application routes and layouts
│
├── components/                  # Reusable UI and dashboard components
│
├── lib/
│   ├── actions/                 # Server-side business operations
│   ├── ai/                      # AI prompts and provider routing
│   └── supabase/                # Supabase browser/server clients
│
├── supabase/
│   ├── migrations/              # Schema, RLS, triggers and RPC
│   ├── seed_admin_provisioning.sql
│   └── reset_operational_data.sql
│
├── tests/                       # Automated Node.js test suites
│
├── docs/                        # Engineering documentation and assets
│
├── proxy.ts                     # Request/session proxy
├── package.json                 # Dependencies and project scripts
└── README.md
```

| Code area | Architectural responsibility |
|---|---|
| `app/` | Route composition, layouts and page-level rendering. |
| `components/` | Shared interface elements and feature components. |
| `lib/actions/` | Server-side operations across brands, creators, campaigns, outreach, AI and imports. |
| `lib/ai/` | Prompt construction, provider selection and fallback handling. |
| `lib/supabase/` | Cookie-aware Supabase clients for browser and server contexts. |
| `supabase/migrations/` | Database evolution, constraints, policies, triggers and RPC functions. |
| `tests/` | Automated checks for application behavior and business rules. |
| `docs/` | Supporting documentation and repository visual assets. |

<sub>Configuration and environment-specific deployment values are intentionally kept outside the application source.</sub>

## Main Product Capabilities

| Capability | Description |
|---|---|
| **Administrator sign-in and workspace scoping** | Organization-scoped access with active-brand workspace switching through `cogniflow_active_brand`. |
| **Brand and campaign management** | Brand voice guidelines, collaboration terms, and campaign tracking (`draft`, `active`, `paused`, `completed`). |
| **Influencer roster** | Agency-wide creator catalog, deduplication by `normalized_handle`, multi-brand assignments, and filtering. |
| **Excel import** | `.xlsx` import with validation and administrator confirmation. |
| **Outreach pipeline** | Nine statuses: `not_contacted`, `draft_ready`, `sent`, `seen`, `replied`, `interested`, `not_interested`, `follow_up_needed`, and `collaborating`. |
| **Message lifecycle** | Human-controlled `draft → approved → sent` lifecycle. |
| **AI-assisted drafting** | Grounded outreach prompt generation with provider and model provenance stored in `ai_generations`. |
| **Dashboard and showcase** | Server-computed KPIs, conversion rates, follow-ups, and a public `/showcase` view. |

> Instagram outreach is tracked by administrators; this application does **not** send Instagram messages automatically. The documented product workflow uses manual creator entry and spreadsheet imports rather than scraping.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Authentication and Database Security

Supabase Auth issues the application session. The application checks that a signed-in user has the administrator role (`role = 'admin'`) in `organization_members`, while PostgreSQL RLS applies organization-scoped policies through `public.is_org_admin(organization_id)`.

The migrations also define database constraints and triggers for relational integrity, outreach status actor enforcement, outreach status auditing (`audit_logs`), and `outreach_messages` lifecycle rules.

These are implementation details, **not a claim of a completed independent security assessment**. In particular:

- The public showcase RPC (`get_public_showcase_data()`) is a `SECURITY DEFINER` function granted to the `anon` role. Review its output and the underlying migration before putting real creator or outreach information on a public deployment.
- The database provisioning script ([`supabase/seed_admin_provisioning.sql`](./supabase/seed_admin_provisioning.sql)) is intended for trusted administrative use. Review it before running it in any environment.
- Never expose a Supabase service-role key or AI provider key to browser code, commit one to Git, or use one as a `NEXT_PUBLIC_` variable.
- The repository includes an operational data-reset SQL script ([`supabase/reset_operational_data.sql`](./supabase/reset_operational_data.sql)). Read its effects carefully; it contains deletion operations.

See [`supabase/migrations/`](./supabase/migrations/) for the database implementation and [`SECURITY.md`](./SECURITY.md) for vulnerability reporting guidance.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Public Showcase Data

The `/showcase` route renders aggregate metrics and public directory and distribution views. The current `get_public_showcase_data()` RPC response, scoped to `slug = 'cogniflow-agency'`, includes:

- **Creator directory:** creator names, Instagram handles, profile URLs, brand names, and addition dates (`influencer_directory`).
- **Outreach records:** outreach record identifiers, creator and brand names, handles, profile URLs, statuses, and status dates (`outreach_items`).
- **Aggregate metrics:** brand, campaign, pipeline, and date-wise progress metrics (`brand_breakdowns`, `pipeline_summary`, `campaign_progress`, `date_wise_progress`, and `date_wise_brand_progress`).

This output is available to unauthenticated callers using the public Supabase key. Do not populate the production organization with information that is not approved for public disclosure. Consider this behavior when assessing privacy, client approval, and public portfolio use.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## AI Providers and Routing

Automatic routing (`auto` mode) uses **Google Gemini** as the primary provider and **Groq** as its automatic fallback.

Fallback is limited to selected provider availability failures, rate limits, network failures, or server-side 5xx responses. It does **not** fall back for authentication failures, invalid requests, or safety refusals.

- **Google Gemini:** primary automatic provider.
- **Groq:** automatic fallback for eligible failures.
- **OpenAI and Anthropic:** optional explicit provider selections.
- **Ollama:** intended for local development only and disabled in Vercel deployments.

Provider calls use server-side environment variables. Provider availability and model options are implemented in [`lib/ai/providers.ts`](./lib/ai/providers.ts); model defaults may change with future code updates.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Excel Import

The server-side import accepts **`.xlsx` workbooks up to 5 MB** (`5 * 1024 * 1024` bytes). It parses worksheets and headers using ExcelJS, previews and validates rows, and applies supported creator, brand-assignment, and outreach data after explicit administrator confirmation.

- CSV import is **not** implemented by the current upload action.
- Import runs are recorded in `public.import_jobs`.
- Implementation: [`lib/actions/excel-import.ts`](./lib/actions/excel-import.ts) and [`lib/excel-import.ts`](./lib/excel-import.ts).

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Prerequisites and Local Setup

### Prerequisites

- **Node.js 20.9 or later** (the minimum declared by the installed Next.js package).
- **npm**.
- A **Supabase project** for application authentication and PostgreSQL.
- **Gemini and Groq API credentials** if AI generation is required.

### Local setup

1. Clone the repository and install the locked dependencies:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to `.env.local` and fill in the values for your Supabase project. Do not commit `.env.local`.

3. Set up the database using the instructions in [Supabase setup](#supabase-setup) before using authenticated application features.

4. Start the development server:

   ```bash
   npm run dev
   ```

The development server is normally available at [http://localhost:3000](http://localhost:3000).

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Environment Variables

The variable names below are based on current source usage. Never put secret values in documentation, browser code, or Git.

| Variable | Required for | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Application data and authentication | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Application data and authentication | Publishable client key; source also supports the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` name. This is not a service-role key. |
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
4. Do not run [`supabase/reset_operational_data.sql`](./supabase/reset_operational_data.sql) unless you have reviewed its deletion operations and confirmed the target database and intended scope.

This repository does not include a Supabase CLI project configuration. Migration application and live database setup must be validated by the project operator; the application setup instructions above do not run database commands automatically.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Development and Validation

Run the following commands from the repository root:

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

The repository has no `vercel.json` or deployment workflow. Vercel can use its standard Next.js project integration.

Before deploying:

1. Review and apply the intended database migrations and trusted administrator provisioning in Supabase.
2. Import the repository into the intended Vercel project.
3. Configure the Supabase public client variables and server-side AI provider variables in the appropriate Vercel environments. Never configure service-role keys as public variables.
4. Build and verify the deployment using the project's actual environment settings.
5. Review the public showcase RPC output and obtain the necessary approvals before enabling public access to real data.

This repository does not automate production deployment. The live deployment and its configuration have not been independently verified as part of this repository documentation.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Known Limitations and Release Considerations

- **Administrator-focused provisioning:** the schema and documentation describe a single administrator per organization (`uq_one_admin_per_organization`).
- **Public showcase exposure:** the public RPC returns identifiable creator details and individual outreach status information.
- **Spreadsheet format:** upload supports `.xlsx`, not CSV, with a 5 MB limit.
- **AI dependencies:** AI availability depends on separately configured provider credentials; Ollama is unavailable on Vercel.
- **External deployment configuration:** live Supabase and Vercel configuration are outside this repository.
- **Licensing and assets:** no license is included. No permission or ownership claim is made for bundled brand or third-party assets. Obtain owner approval before public reuse or publication.

## License and Contributions

No license has been selected in this repository. Until the owner makes and records a licensing decision, do not assume that the code or bundled assets are licensed for reuse. Before contributing or distributing, confirm the applicable rights with the repository owner.
