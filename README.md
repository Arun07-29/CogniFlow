<div align="center">

<img src="./docs/assets/cogniflow-logo.png" alt="CogniFlow logo" width="124" />

<br /><br />

<img src="./docs/assets/cogniflow-hero.svg" alt="CogniFlow — Creator Relationship Management & Outreach Platform" width="100%" />

<br /><br />

**Discover creators. Manage relationships. Coordinate outreach.**

[Overview](#overview) · [Features](#features) · [Technology Stack](#technology-stack) · [Architecture](#architecture) · [Database](#database-architecture) · [Security](#security--privacy) · [Getting Started](#getting-started) · [Deployment](#deployment)

<br />

[![Next.js](https://img.shields.io/badge/Next.js-16-09090B?style=flat-square&logo=nextdotjs&logoColor=FFFFFF)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-09090B?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-09090B?style=flat-square&logo=typescript&logoColor=3178C6)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_RLS-09090B?style=flat-square&logo=supabase&logoColor=3ECF8E)](https://supabase.com/)

</div>

<br />

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Overview

**CogniFlow** is an influencer relationship-management and outreach platform built for agency and brand teams. It centralizes creator profiles, brand relationships, campaign management, outreach tracking, AI-assisted message drafting, and operational analytics inside an organization-scoped administrator workspace, paired with a separate public progress showcase.

AI assists with drafting outreach messages, while human administrators remain responsible for reviewing, approving, and manually sending every message.

> [!WARNING]
> **Public showcase disclosure:** The `/showcase` route is accessible without authentication. Its current `get_public_showcase_data()` `SECURITY DEFINER` RPC returns individual creator names, Instagram handles, profile URLs, brand associations, and individual outreach statuses and dates, in addition to aggregate metrics. **This is not an aggregate-only or private view.** Confirm authorization and consent before exposing real creator or client data.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Features

- **Brand workspaces** — manage brand profiles, voice guidelines, collaboration terms, and active workspace switching via `cogniflow_active_brand`.
- **Creator CRM** — maintain a centralized influencer catalog, deduplicate creators by `normalized_handle`, and assign creators to multiple brands.
- **Campaign management** — organize brand-scoped campaigns (`draft`, `active`, `paused`, `completed`) with budgets and date ranges.
- **Nine-stage outreach pipeline** — track outreach from `not_contacted` through `draft_ready`, `sent`, `seen`, `replied`, `interested`, `not_interested`, `follow_up_needed`, and `collaborating`.
- **AI-assisted message drafting** — generate context-aware drafts with immutable provider/model provenance (`ai_generations`) and a human-controlled `draft → approved → sent` message lifecycle.
- **Excel `.xlsx` import** — parse, preview, validate, and import `.xlsx` workbooks (up to 5 MB; CSV is not supported) with administrator confirmation and `import_jobs` tracking ([`lib/actions/excel-import.ts`](./lib/actions/excel-import.ts), [`lib/excel-import.ts`](./lib/excel-import.ts)).
- **Dashboard & public showcase** — monitor internal pipeline KPIs and conversion metrics, alongside the unauthenticated `/showcase` progress view.

> Instagram outreach is tracked manually by administrators. CogniFlow does **not** scrape Instagram, automate DMs, scrape inboxes, or independently send messages.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Technology Stack

<div align="center">

<table>
  <tr>
    <td align="center" width="110">
      <img src="./docs/assets/logos/nextjs.svg" width="34" height="34" alt="Next.js" /><br />
      <sub><a href="https://nextjs.org/"><strong>Next.js 16</strong></a></sub>
    </td>
    <td align="center" width="110">
      <img src="./docs/assets/logos/react.svg" width="34" height="34" alt="React" /><br />
      <sub><a href="https://react.dev/"><strong>React 19</strong></a></sub>
    </td>
    <td align="center" width="110">
      <img src="./docs/assets/logos/typescript.svg" width="34" height="34" alt="TypeScript" /><br />
      <sub><a href="https://www.typescriptlang.org/"><strong>TypeScript 5</strong></a></sub>
    </td>
    <td align="center" width="110">
      <img src="./docs/assets/logos/tailwindcss.svg" width="34" height="34" alt="Tailwind CSS" /><br />
      <sub><a href="https://tailwindcss.com/"><strong>Tailwind CSS 4</strong></a></sub>
    </td>
    <td align="center" width="110">
      <img src="./docs/assets/logos/supabase.svg" width="34" height="34" alt="Supabase" /><br />
      <sub><a href="https://supabase.com/"><strong>Supabase</strong></a></sub>
    </td>
    <td align="center" width="110">
      <img src="./docs/assets/logos/postgresql.svg" width="34" height="34" alt="PostgreSQL" /><br />
      <sub><a href="https://www.postgresql.org/"><strong>PostgreSQL</strong></a></sub>
    </td>
    <td align="center" width="110">
      <img src="./docs/assets/logos/nodejs.svg" width="34" height="34" alt="Node.js" /><br />
      <sub><a href="https://nodejs.org/"><strong>Node.js 20.9+</strong></a></sub>
    </td>
    <td align="center" width="110">
      <img src="./docs/assets/logos/gemini.svg" width="34" height="34" alt="Google Gemini" /><br />
      <sub><a href="https://ai.google.dev/"><strong>Gemini AI</strong></a></sub>
    </td>
  </tr>
</table>

</div>

Supporting libraries include Base UI primitives, shadcn component setup, Lucide React, ExcelJS (`.xlsx` parsing), `@supabase/ssr`, and the Node.js built-in test runner. Exact versions are declared in [`package.json`](./package.json) and locked in [`package-lock.json`](./package-lock.json).

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Architecture

CogniFlow follows a **Next.js-first architecture** using the **Next.js 16 App Router** as both its presentation and server layer; there is no separate backend service or custom `app/api/*` REST layer in this repository.

| Layer | Responsibility |
|---|---|
| **Presentation layer** | Administrator workspace, creator management, and the public `/showcase`. |
| **Application layer** | Session checks, administrator authorization, Server Actions, `.xlsx` imports, and AI orchestration. |
| **Data layer** | Organization-scoped PostgreSQL records, relational integrity, Row-Level Security, and RPC functions. |

```mermaid
flowchart TB
    classDef client fill:#141414,stroke:#303030,color:#F4F4F5,stroke-width:1.4px
    classDef server fill:#0B0B0E,stroke:#2BEE34,color:#F4F4F5,stroke-width:1.4px
    classDef data fill:#071A08,stroke:#2BEE34,color:#F4F4F5,stroke-width:1.4px
    classDef ext fill:#141414,stroke:#52525B,color:#E4E4E7,stroke-width:1.2px

    subgraph Client["Browser"]
        B["Admin UI (/(dashboard)/*, /login)"]:::client
        P["Public Showcase (/showcase)"]:::client
    end

    subgraph Next["Next.js App Router (Frontend & Server Layer)"]
        PR["Request Proxy (proxy.ts)"]:::server
        AU["Session & Admin Authorization (lib/auth.ts)"]:::server
        SA["Server Actions & App Logic (lib/actions/*)"]:::server
        EX["ExcelJS .xlsx Import (lib/excel-import.ts)"]:::server
        AI["AI Orchestration (lib/ai/*)"]:::server
    end

    subgraph Supabase["Supabase Platform"]
        AUTH["Supabase Auth (Sessions & JWT)"]:::data
        PG["PostgreSQL with Row-Level Security (11 public.* tables + triggers)"]:::data
        RPC["Public Showcase RPC (get_public_showcase_data)"]:::data
    end

    subgraph Providers["External & Local AI Integrations"]
        G["Google Gemini (Primary)"]:::ext
        Q["Groq (Eligible-Failure Fallback)"]:::ext
        O["OpenAI / Anthropic (Optional Explicit)"]:::ext
        L["Local Ollama (Local Dev Only, Disabled on Vercel)"]:::ext
    end

    B -->|"Page requests & mutations"| PR
    PR -->|"Validate session & admin role"| AU
    AU -->|"Verify user"| AUTH
    AU -->|"Authorized"| SA
    SA -->|"Cookie-aware SSR client"| PG
    SA --> EX
    SA --> AI

    P -->|"Unauthenticated request"| PR
    PR -->|"Allow /showcase"| RPC
    RPC --> PG

    AI --> G
    AI -.->|"Eligible failure"| Q
    AI -.->|"Explicit selection"| O
    AI -.->|"Localhost only"| L
```

**How a typical authenticated operation works:**
1. **Authenticate** — Supabase Auth establishes the user's session.
2. **Authorize** — `proxy.ts` refreshes cookies and application-level checks (`verifyAdminSession()`) verify administrator membership.
3. **Execute** — Next.js Server Actions perform the requested business operation.
4. **Protect** — PostgreSQL RLS independently enforces organization-level data access.
5. **Persist** — The cookie-aware Supabase SSR client reads or writes the relevant records.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Database Architecture

CogniFlow stores application data in **11 business tables** in the `public` schema (defined in [`20261111000000_init_cogniflow_v4_2.sql`](./supabase/migrations/20261111000000_init_cogniflow_v4_2.sql)), alongside Supabase's managed `auth.users` table (`AUTH_USERS` below).

| Domain | Tables | Purpose |
|---|---|---|
| **Identity & tenancy** | `organizations`, `organization_members` | Agency ownership and administrator membership. |
| **Creator management** | `brands`, `influencers`, `brand_influencers` | Brand workspaces, creator catalog, and brand assignments. |
| **Campaign operations** | `campaigns`, `import_jobs` | Campaign organization and `.xlsx` import tracking. |
| **Outreach** | `outreach_records`, `outreach_messages` | Creator outreach status and message lifecycle. |
| **AI & auditing** | `ai_generations`, `audit_logs` | AI generation provenance and operational audit history. |

```mermaid
erDiagram
    AUTH_USERS ||--o{ ORGANIZATION_MEMBERS : "user_id"
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : "has_members"
    ORGANIZATIONS ||--o{ BRANDS : "owns"
    ORGANIZATIONS ||--o{ INFLUENCERS : "catalogs"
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
        uuid id PK
    }
    ORGANIZATIONS {
        uuid id PK
        string slug UK
    }
    ORGANIZATION_MEMBERS {
        uuid id PK
        uuid organization_id FK
        uuid user_id FK
        string role
    }
    BRANDS {
        uuid id PK
        uuid organization_id FK
        string slug
    }
    INFLUENCERS {
        uuid id PK
        uuid organization_id FK
        string normalized_handle
    }
    BRAND_INFLUENCERS {
        uuid id PK
        uuid organization_id FK
        uuid brand_id FK
        uuid influencer_id FK
    }
    CAMPAIGNS {
        uuid id PK
        uuid organization_id FK
        uuid brand_id FK
        string status
    }
    OUTREACH_RECORDS {
        uuid id PK
        uuid organization_id FK
        uuid brand_influencer_id FK
        uuid campaign_id FK
        string status
    }
    AI_GENERATIONS {
        uuid id PK
        uuid organization_id FK
        uuid outreach_record_id FK
        string provider
        string model
    }
    OUTREACH_MESSAGES {
        uuid id PK
        uuid organization_id FK
        uuid outreach_record_id FK
        uuid ai_generation_id FK
        string status
    }
    IMPORT_JOBS {
        uuid id PK
        uuid organization_id FK
        uuid brand_id FK
        uuid imported_by FK
        string status
    }
    AUDIT_LOGS {
        uuid id PK
        uuid organization_id FK
        uuid actor_id FK
        string entity_type
    }
```

**Organization isolation & RLS:** Every business table includes `organization_id` and enforces Row-Level Security via `public.is_org_admin(organization_id)` (checking `organization_members` for `user_id = auth.uid()` and `role = 'admin'`). Direct table privileges are revoked from `anon` and `PUBLIC`; unauthenticated access is limited to `public.get_public_showcase_data()`.

**Membership & scoped uniqueness:** In `organization_members`, the table schema allows multiple members per organization (`UNIQUE(organization_id, user_id)`), while the partial unique index `uq_one_admin_per_organization` (`WHERE role = 'admin'`) enforces at most one administrator per organization. Uniqueness for `brands.slug` (`UNIQUE(organization_id, slug)`) and `influencers.normalized_handle` (`UNIQUE(organization_id, normalized_handle)`) is organization-scoped rather than global.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Project Structure

```text
CogniFlow/
├── app/                  # App Router routes, layouts, login, dashboard, and /showcase
├── components/           # Reusable layout, dashboard, and UI components
├── lib/
│   ├── actions/          # Server Actions (auth, workspace, brands, influencers, outreach, AI, import)
│   ├── ai/               # Grounded prompt builder and AI provider router
│   └── supabase/         # Browser and cookie-aware SSR Supabase clients
├── supabase/
│   ├── migrations/       # PostgreSQL schema, triggers, RLS policies, and showcase RPC
│   ├── seed_admin_provisioning.sql
│   └── reset_operational_data.sql
├── tests/                # Node.js test suites
├── docs/                 # Engineering documentation and visual assets
├── proxy.ts              # Request/session refresh and route protection proxy
└── package.json          # Dependencies and project scripts
```

<sub>Configuration and environment-specific deployment values are intentionally kept outside the application source.</sub>

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Security & Privacy

- **Authentication & authorization** — Supabase Auth establishes sessions; `verifyAdminSession()` (`lib/auth.ts`) and dashboard layouts verify `role = 'admin'` in `organization_members`.
- **Database RLS & triggers** — PostgreSQL RLS scopes all 11 tables by `organization_id`, while `SECURITY DEFINER` triggers enforce message lifecycle immutability (`draft → approved → sent`) and audit outreach status transitions in `audit_logs`.
- **Server-only secrets** — Never expose Supabase service-role credentials or AI provider API keys in browser code, Git, or `NEXT_PUBLIC_` variables.
- **Administrative SQL scripts** — Review [`supabase/seed_admin_provisioning.sql`](./supabase/seed_admin_provisioning.sql) before provisioning an admin, and review [`supabase/reset_operational_data.sql`](./supabase/reset_operational_data.sql) carefully before running it (it performs deletion operations).

These are implementation details, **not a claim of a completed independent security assessment**.

> [!CAUTION]
> **Public showcase exposure:** The `/showcase` page calls `get_public_showcase_data()` as `anon`. The RPC returns individual creator names, Instagram handles, profile URLs, brand associations, and individual outreach statuses and dates alongside aggregate metrics. Obtain client and creator consent before populating real data.

See [`SECURITY.md`](./SECURITY.md) for vulnerability reporting and [`supabase/migrations/`](./supabase/migrations/) for the exact SQL policies and RPC definitions.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## AI Providers

Provider routing and model defaults are implemented in [`lib/ai/providers.ts`](./lib/ai/providers.ts) using server-side environment variables:

- **Automatic mode (`auto`)** — Uses **Google Gemini** (`gemini-3.1-flash-lite` default) as the primary provider and falls back once to **Groq** (`openai/gpt-oss-120b` default) on eligible availability, rate-limit, network, or server errors (never on auth errors, bad requests, or safety refusals).
- **Optional explicit providers** — **OpenAI** (`gpt-4o-mini` default) and **Anthropic** (`claude-sonnet-4-20250514` default) can be selected explicitly when configured.
- **Local development (`ollama`)** — Local **Ollama** (`gemma4:latest` default) is restricted to localhost/loopback URLs when `OLLAMA_ENABLED=true` and is automatically disabled in Vercel deployments.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Getting Started

### Requirements

- **Node.js 20.9 or later** and **npm**
- A **Supabase** project
- **Gemini** and **Groq** API keys (if AI drafting is used)

### Installation & Environment

1. Clone the repository and install dependencies:

   ```bash
   git clone https://github.com/Arun07-29/CogniFlow.git
   cd CogniFlow
   npm ci
   ```

2. Copy `.env.example` to `.env.local` and configure your environment variables (never commit `.env.local`):

   | Variable | Status | Purpose |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Required | Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Required | Supabase publishable key (`NEXT_PUBLIC_SUPABASE_ANON_KEY` also supported) |
   | `GEMINI_API_KEY` | Required for AI (`auto`) | Server-side Google Gemini API key |
   | `GROQ_API_KEY` | Optional (fallback) | Server-side Groq API key for automatic fallback |
   | `GEMINI_MODEL`, `GROQ_MODEL` | Optional | Override default Gemini or Groq model |
   | `OPENAI_API_KEY`, `OPENAI_MODEL` | Optional | Explicit OpenAI provider selection |
   | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Optional | Explicit Anthropic provider selection |
   | `OLLAMA_ENABLED`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | Optional (local only) | Local Ollama configuration; disabled on Vercel |

### Supabase Setup

1. Create a Supabase project and configure Auth for administrator sign-in.
2. Review and apply the SQL migrations in [`supabase/migrations/`](./supabase/migrations/) in timestamp order using a trusted database-administration workflow.
3. Review and run [`supabase/seed_admin_provisioning.sql`](./supabase/seed_admin_provisioning.sql) to bind your administrator account in `organization_members`.
4. Do not run [`supabase/reset_operational_data.sql`](./supabase/reset_operational_data.sql) unless you have reviewed its deletion operations and confirmed the target database.

> This repository does not include a Supabase CLI project configuration; migration execution and live database setup must be verified by the operator.

### Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Development Checks

```bash
npm run lint
npm test
npx tsc --noEmit --incremental false
npm run build
```

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Deployment

CogniFlow can be deployed via Vercel's standard Next.js integration (no `vercel.json` is required):

1. Apply and verify all Supabase migrations and administrator provisioning.
2. Import the repository into Vercel and configure the public Supabase and server-side AI environment variables.
3. Run a production build and verify the deployment against your Supabase project.
4. Review the `/showcase` RPC output and obtain required approvals before enabling public access to real data.

Live Supabase and Vercel deployments are external to this repository and are not independently verified here.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Known Limitations & License

- **Administrator-focused provisioning:** The schema and provisioning script enforce at most one administrator per organization (`uq_one_admin_per_organization`).
- **Public showcase exposure:** The public RPC returns identifiable creator details and individual outreach status information.
- **Spreadsheet format:** Upload supports `.xlsx`, not CSV, with a 5 MB limit.
- **AI dependencies:** AI availability depends on separately configured provider credentials; Ollama is unavailable on Vercel.
- **External deployment configuration:** Live Supabase and Vercel configuration are outside this repository.
- **License:** No license has currently been declared. Do not assume the code or bundled assets are licensed for reuse until the repository owner selects and adds an appropriate license.
