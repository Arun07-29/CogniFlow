<div align="center">

<img src="./docs/assets/cogniflow-logo.png" alt="CogniFlow logo" width="198" />

<br /><br />

<img src="./docs/assets/cogniflow-hero.svg" alt="CogniFlow — Creator Relationship Management & Outreach Platform" width="100%" />

<br /><br />

**Discover creators. Manage relationships. Coordinate outreach.**

[Overview](#overview) · [Features](#features) · [Technology Stack](#technology-stack) · [Architecture](#architecture) · [Database](#database-architecture) · [Security](#security--privacy) · [Getting Started](#getting-started) · [Deployment](#deployment)

<br />

[![Next.js](https://img.shields.io/badge/Next.js-16-111111?style=flat-square&labelColor=F5C400)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-111111?style=flat-square&labelColor=F5C400)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-111111?style=flat-square&labelColor=F5C400)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_RLS-111111?style=flat-square&labelColor=F5C400)](https://supabase.com/)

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

| Layer | Technologies |
|---|---|
| Web application | [Next.js 16](https://nextjs.org/), [React 19](https://react.dev/), [TypeScript 5](https://www.typescriptlang.org/) |
| Styling and UI | [Tailwind CSS 4](https://tailwindcss.com/), Base UI primitives, shadcn component setup, Lucide React |
| Data and authentication | [Supabase](https://supabase.com/) SSR/client libraries, [PostgreSQL](https://www.postgresql.org/) |
| Integrations | ExcelJS for `.xlsx`; Gemini primary and Groq fallback for automatic AI routing |
| Runtime and tests | [Node.js 20.9+](https://nodejs.org/), Node.js built-in test runner |

Exact dependency versions are declared in [`package.json`](./package.json) and locked in [`package-lock.json`](./package-lock.json).

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Architecture

CogniFlow follows a **Next.js-first architecture** using the **Next.js 16 App Router** as both its presentation and server layer; there is no separate backend service or custom `app/api/*` REST layer in this repository.

| Layer | Responsibility |
|---|---|
| **Presentation** | Private administrator workspace and the public progress showcase. |
| **Application** | Next.js server handles authenticated workflows, data access, imports, and AI-assisted drafting. |
| **Data & infrastructure** | Supabase Auth and PostgreSQL provide sessions, persistent data, and row-level access policies. |
| **External AI providers** | Gemini is primary, Groq is the automatic fallback, OpenAI/Anthropic are optional, and Ollama is local-only. |

```mermaid
%%{init: {"theme":"base","themeVariables":{"primaryColor":"#FFFFFF","primaryTextColor":"#111111","primaryBorderColor":"#F5C400","lineColor":"#111111","secondaryColor":"#FFFDF2","tertiaryColor":"#F5F5F5","fontFamily":"Arial, sans-serif"},"flowchart":{"curve":"basis","nodeSpacing":34,"rankSpacing":42}}}%%
flowchart LR
    classDef presentation fill:#FFFDF2,stroke:#F5C400,color:#111111,stroke-width:2px
    classDef application fill:#FFFFFF,stroke:#111111,color:#111111,stroke-width:1.5px
    classDef data fill:#F5F5F5,stroke:#111111,color:#111111,stroke-width:1.5px
    classDef provider fill:#FFFFFF,stroke:#777777,color:#111111,stroke-width:1.2px

    subgraph Presentation["PRESENTATION"]
        direction TB
        ADMIN["Administrator workspace"]:::presentation
        SHOWCASE["Public progress showcase"]:::presentation
    end

    subgraph Application["APPLICATION"]
        direction TB
        SERVER["Next.js application server"]:::application
        AI["AI-assisted drafting"]:::application
    end

    subgraph Data["DATA & INFRASTRUCTURE"]
        direction TB
        AUTH["Supabase Auth"]:::data
        DB["Supabase PostgreSQL<br/>organization-scoped policies"]:::data
    end

    subgraph Providers["EXTERNAL AI PROVIDERS"]
        direction TB
        GEMINI["Gemini · primary"]:::provider
        GROQ["Groq · fallback"]:::provider
        OPTIONAL["OpenAI / Anthropic<br/>optional selection"]:::provider
        OLLAMA["Ollama · local development"]:::provider
    end

    ADMIN <-->|"authenticated request / response"| SERVER
    SHOWCASE <-->|"public request / response"| SERVER
    SERVER <-->|"admin session checks"| AUTH
    SERVER <-->|"private data and public showcase"| DB
    SERVER --> AI
    AI <-->|"primary request / response"| GEMINI
    AI -.->|"eligible Gemini failure"| GROQ
    AI -.->|"optional selection"| OPTIONAL
    AI -.->|"local only"| OLLAMA
```

Authenticated requests are checked by the application and scoped again by PostgreSQL row-level policies. The public showcase requests its data through Supabase; AI drafts are generated server-side and returned for human review.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Database Architecture

CogniFlow stores application data in **11 business tables** in PostgreSQL. Supabase Auth also provides the managed user identity records referenced by the application.

| Domain | Tables | Purpose |
|---|---|---|
| **Identity & tenancy** | Organizations, administrator membership | Agency ownership and authorized administrators. |
| **Creator management** | Creator catalog, brand-creator assignments | Shared profiles and brand-specific relationships. |
| **Campaigns** | Brand workspaces, campaigns | Campaigns belong to a brand workspace. |
| **Outreach** | Outreach records, message history | Tracks creator-brand progress and human-managed messages. |
| **AI & auditing** | AI drafts, import history, audit trail | Records generated drafts, imports, and status changes. |

```mermaid
%%{init: {"theme":"base","themeVariables":{"primaryColor":"#FFFFFF","primaryTextColor":"#111111","primaryBorderColor":"#F5C400","lineColor":"#111111","secondaryColor":"#FFFDF2","tertiaryColor":"#F5F5F5","fontFamily":"Arial, sans-serif"},"flowchart":{"curve":"basis","nodeSpacing":26,"rankSpacing":34}}}%%
flowchart TB
    classDef entity fill:#FFFFFF,stroke:#111111,color:#111111,stroke-width:1.4px
    classDef anchor fill:#FFFDF2,stroke:#F5C400,color:#111111,stroke-width:2px
    classDef record fill:#F5F5F5,stroke:#111111,color:#111111,stroke-width:1.4px

    subgraph Identity["IDENTITY & TENANCY"]
        direction LR
        ORG["Organization"]:::anchor
        MEMBER["Administrator membership"]:::entity
        ORG -->|"has"| MEMBER
    end

    subgraph Creators["CREATOR MANAGEMENT"]
        direction LR
        CREATOR["Creator profile"]:::entity
        LINK["Brand-creator relationship"]:::entity
        CREATOR -->|"can be linked to brands"| LINK
    end

    subgraph Campaigns["CAMPAIGNS"]
        direction LR
        BRAND["Brand workspace"]:::anchor
        CAMPAIGN["Campaign"]:::entity
        BRAND -->|"organizes"| CAMPAIGN
    end

    subgraph Outreach["OUTREACH"]
        direction LR
        RECORD["Outreach progress"]:::record
        MESSAGE["Message history"]:::entity
        RECORD -->|"contains"| MESSAGE
    end

    subgraph Audit["AI & AUDITING"]
        direction LR
        GENERATION["AI draft record"]:::entity
        IMPORT["Import history"]:::entity
        LOG["Audit trail"]:::entity
    end

    ORG -->|"owns"| BRAND
    ORG -->|"catalogs"| CREATOR
    ORG -->|"tracks"| IMPORT
    ORG -->|"records changes in"| LOG
    BRAND -->|"evaluates creators through"| LINK
    LINK -->|"starts"| RECORD
    CAMPAIGN -.->|"may group"| RECORD
    RECORD -->|"may have drafts from"| GENERATION
    GENERATION -.->|"may inform"| MESSAGE
```

This is a user-facing overview, not the full schema. See **[Detailed database architecture](./docs/database-architecture.md)** for all 11 tables, columns, key constraints, and relationship details. The schema also enforces organization-scoped access and cross-brand consistency; the public showcase disclosure above remains applicable.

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
