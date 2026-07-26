# B2B Workflow Automation Internal Tool

An internal operations console that runs a recruitment delivery team's daily workflow — candidate records, resume marketing, outreach cadences, reply triage, and follow-up accountability — in one place instead of across spreadsheets and inboxes.

---

## Context

This was built for an internal team, not for end customers.

The users are the operations staff ("CSMs" — client success managers) who run recruitment delivery day to day, plus an admin who owns capacity and quality. Every screen is designed around *an operator working a queue*, not around a candidate browsing jobs.

The tool is the team's system of record and its daily driver at the same time.

---

## Problem

A recruitment operations team was running delivery out of spreadsheets, personal inboxes, and memory. Concretely:

- **No single source of truth.** Candidate details, target roles, CV versions, and outreach history lived in different places. Answering "what's the status of this person?" meant asking whoever owned them.
- **Outreach was manual and lossy.** Sending a first email was easy. Sending the *third* follow-up on day 14, to the right person, with the right context, was not — so follow-ups silently died.
- **Replies fell through.** Inbound responses landed in individual inboxes. Out-of-office autoresponders looked identical to real interest until someone read them.
- **No daily structure.** Each operator decided their own order of work. Work got skipped, and nobody could see it had been skipped.
- **No visibility.** An admin could not see throughput, per-operator load, or which accounts were stalling without manually assembling it.

The cost was not one big failure. It was steady leakage — follow-ups not sent, replies not actioned, and no way to detect either.

---

## Solution

A single internal console that turns the team's implicit process into explicit, trackable state.

The core idea: **every unit of work becomes a queue item with a status**, and the system — not a person's memory — decides what is due.

- Candidate records are structured, so job matching and outreach can be automated against them.
- Outreach lives in a state machine (`draft → queued → scheduled → sent → replied`), so nothing is "probably sent."
- Multi-touch cadences schedule follow-ups on day offsets. A background tick promotes them when due.
- Inbound replies are ingested over IMAP and auto-classified, so the team triages a sorted list rather than an inbox.
- A daily SOP checklist makes the routine explicit and auditable per operator.
- Admin dashboards read from the same records, so reporting is a view — not a separate spreadsheet.

---

## Key features

**Candidate & account management**
- Structured records: role, experience, target titles/industries/locations, salary band, work mode, notice period, blocked companies.
- Assignment to an owning operator, with status lifecycle (`onboarding → active → paused → completed`).
- Self-serve onboarding form that writes straight into the record.
- Activity timeline per account.

**Resume marketing**
- Parse an uploaded CV into structured sections.
- Generate role-targeted CV variants with an ATS score and highlighted strengths.
- Render a clean PDF from the structured data.
- Attach the right variant to outreach automatically.

**Role sourcing & matching**
- Pluggable job-source adapters (each degrades gracefully when its key is absent).
- A **title gate** filters on role-title variants and company blocklists *before* scoring, so noise never reaches the operator.
- Surviving roles are scored against the candidate profile and queued for review.
- Manual CSV import for roles sourced outside the tool.

**Outreach & cadences**
- Template library keyed by contact type (recruiter / hiring manager / director+) × seniority band, so tone matches the audience.
- Multi-touch cadences across email and LinkedIn over a day-offset schedule.
- Throttled batch send — the same path for manual sends and scheduled campaigns.
- Scheduled campaigns launched by an in-process scheduler tick.

**Reply handling**
- IMAP inbox scanning per connected mailbox.
- Cheap regex pre-check catches out-of-office autoresponders before spending an AI call.
- Remaining replies are classified into `interested / not_now / not_interested / auto_reply / unclear`.

**Team operations**
- Daily queue and daily-ops runner (scan → enrich → queue).
- Daily SOP checklist with per-operator completion tracking.
- Admin-only team roster and throughput metrics.
- Weekly reports with tokenized public share links.

---

## Workflow overview

```
 Onboarding form ──► Candidate record ──► CV parse ──► CV variants (ATS-scored)
                                              │
                                              ▼
                       Role sourcing ──► Title gate ──► Score ──► Match queue
                                                                     │
                                                                     ▼
                              Template select (contact type × seniority)
                                                                     │
                                                                     ▼
                    Outreach: draft ─► queued ─► scheduled ─► sent ─► replied
                                          ▲                            │
                                          │                            ▼
                        Cadence scheduler │                   IMAP reply scan
                        (promotes due     │                            │
                         follow-ups)      └──────── triage ◄─── auto-classify
                                                                     │
                                                                     ▼
                                            Daily SOP ──► Weekly report ──► Share link
```

---

## Product thinking

A few decisions worth calling out, because they were the difference between a demo and something a team actually used.

**Queues, not dashboards.** The first instinct is a dashboard with numbers. But an operator opening the tool at 9am needs one answer: *what do I do next?* So the primary surfaces are work queues with a defined order. Metrics are for the admin, on a separate screen.

**The system owns "due," not the human.** Follow-ups were the biggest leak. Making follow-ups a *scheduled row* that a background tick promotes — rather than a reminder someone acts on — is what made them reliable. If the process depends on remembering, it will fail at volume.

**Filter before you score.** Role sourcing returns a lot of near-misses. Scoring everything and sorting produces a long list where position 40 is still garbage. Gating on title variants and company blocklists *first* means the operator's list is short and every row is plausible. Cheaper too — fewer rows reach the expensive scoring path.

**Spend the cheap check first.** Reply classification runs a regex pass for autoresponders before any AI call. A large share of inbound is out-of-office noise; there's no reason to pay for a model call to detect it.

**Templates are a matrix, not a list.** One "follow-up template" forces a compromise in tone. Keying templates on contact type × seniority band lets the copy actually fit the recipient, while keeping the count manageable.

**Degrade, don't crash.** Every external provider is optional. Missing a key disables that source and leaves the rest working. An internal tool that won't boot without six vendor keys doesn't get adopted.

**Make the routine auditable.** The SOP checklist exists because "did you do your follow-ups today?" was previously unanswerable. Explicit, per-person, per-day.

---

## Tech stack

| Layer | Choice |
|---|---|
| Runtime & package manager | Bun |
| Backend | Hono, TypeScript |
| Database | SQLite via Prisma ORM (23 models) |
| Auth | Better Auth — email/password, `admin` / `csm` roles |
| Validation | Zod (shared request/response contracts) |
| Frontend | React 18, Vite, TypeScript |
| UI | Tailwind CSS, shadcn/ui, Radix primitives, Framer Motion |
| Data layer | TanStack React Query |
| Routing | React Router v6 |
| Charts | Recharts |
| PDF | @react-pdf/renderer |
| Email | Nodemailer (send), ImapFlow + mailparser (inbound) |
| AI | Anthropic SDK — CV parsing, reply classification, report drafting |

**Architecture note:** API contracts are defined once as Zod schemas in `backend/src/types.ts` and imported by both sides, so the frontend and backend cannot drift. All application routes return a `{ data: ... }` envelope; the client unwraps it in one place.

---

## AI tools used during build

- **Claude Code** — the primary build tool. Used for scaffolding route modules, generating the shadcn/ui component layer, refactoring the outreach state machine, and reviewing the schema as it grew.
- **Anthropic API (Claude)** — runtime dependency, not just a build aid: CV parsing into structured sections, reply classification, and weekly-report drafting.

The build was AI-assisted throughout, but the architecture decisions in **Product thinking** above — the queue model, the gate-before-score ordering, the cheap-check-first classifier — were the parts that needed judgment, and they're what the code is actually shaped by.

---

## Screenshots

> Screenshots are not included in this public repo yet. Every screen in this tool renders live candidate and client data, so nothing could be captured without either scrubbing it or seeding a demo database first.

Add sanitized captures to [`docs/screenshots/`](docs/screenshots/) and link them here. Suggested set:

| Screen | Path | Shows |
|---|---|---|
| Overview | `docs/screenshots/overview.png` | KPI cards, pipeline funnel, activity feed |
| Candidate detail | `docs/screenshots/candidate-detail.png` | Record, CV variants, outreach history |
| Daily queue | `docs/screenshots/daily-queue.png` | The operator's work queue |
| Cadences | `docs/screenshots/cadences.png` | Multi-touch sequence with day offsets |
| Replies | `docs/screenshots/replies.png` | Auto-classified inbound triage |
| Team metrics | `docs/screenshots/team-metrics.png` | Admin throughput view |

**Before capturing:** run against seeded sample data only. See [Sample data](#sample-data).

---

## How to run locally

**Prerequisites:** [Bun](https://bun.sh) 1.x

```bash
git clone https://github.com/thecodershivam/b2b-workflow-automation-internal-tool.git
cd b2b-workflow-automation-internal-tool
```

**1. Backend**

```bash
cd backend
cp .env.example .env          # then set BETTER_AUTH_SECRET (see below)
bun install
bunx prisma generate
bunx prisma db push           # creates the local SQLite database
bun run dev                   # http://localhost:3000
```

Generate an auth secret:

```bash
openssl rand -base64 32
```

**2. Create the first admin**

Credentials are passed in — never hardcoded:

```bash
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='<a-strong-password>' \
  bun run scripts/seed-admin.ts
```

**3. Frontend** (in a second terminal)

```bash
cd webapp
cp .env.example .env          # VITE_BACKEND_URL=http://localhost:3000
bun install
bun run dev                   # http://localhost:8000
```

Sign in at `http://localhost:8000/login` with the admin credentials from step 2.

**Checks**

```bash
cd backend && bun run typecheck
cd webapp  && bun run lint && bun run build
```

The app boots and is fully navigable with **no third-party API keys set** — job sourcing, enrichment, and AI features simply stay inactive.

---

## Environment variables

Never commit a filled-in `.env`. Both `.env.example` files contain placeholders only.

### `backend/.env`

| Variable | Required | Purpose |
|---|---|---|
| `BETTER_AUTH_SECRET` | **Yes** | Session signing key. Generate with `openssl rand -base64 32`. |
| `DATABASE_URL` | No | Defaults to `file:./dev.db`. |
| `PORT` | No | Defaults to `3000`. |
| `BACKEND_URL` | No | Public backend origin. Blank for local dev. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | Seed only | Consumed by `scripts/seed-admin.ts`. |
| `ANTHROPIC_API_KEY` | No | CV parsing, reply classification, report drafting. |
| `APIFY_API_KEY` + `APIFY_*_ACTOR` | No | Job-board sourcing adapters. |
| `SCRAPER_API_KEY` | No | HTML fetch proxy. |
| `SERPER_API_KEY` | No | Search-based sourcing. |
| `GROWTHTOOLKIT_API_KEY` | No | Contact enrichment. |
| `RAPIDAPI_KEY` | No | JSearch role search. |

### `webapp/.env`

| Variable | Required | Purpose |
|---|---|---|
| `VITE_BACKEND_URL` | Dev only | Backend origin during development. Leave blank in production so the app uses relative `/api/...` URLs. |
| `VITE_KICKOFF_BOOKING_URL` | No | Scheduling link shown after onboarding. Falls back to a placeholder. |

> ⚠️ Anything prefixed `VITE_` is **inlined into the client bundle and publicly visible**. Never put a secret there.

---

## Sample data

**This repository ships with no real data.** The database is created empty by `prisma db push`, and the only data committed to source control is generic public reference material:

- `webapp/src/data/` — company names, industries, job titles, skills, locations (public reference lists)
- `backend/src/data/cities.ts` — city/state/country list
- Built-in email templates, cadences, and SOP items — seeded on boot, fully tokenized (`{{candidate_name}}`, `{{target_company}}`) with no real content baked in

To populate a demo environment for screenshots, create records through the UI using placeholder values — `Candidate A`, `Recruiter A`, `Company A`, `candidate@example.com`, `+10000000000`. Uploaded CVs are written to a gitignored runtime directory and never enter the repo.

---

## What I would improve next

**Correctness and safety**
- **Encrypt mailbox app passwords at rest.** They're currently stored as plaintext columns and only masked on read. This is the most important item on the list.
- **Move scheduling out of the app process.** The campaign tick runs inside the long-lived Bun process with an in-memory overlap guard. That's fine on one instance and breaks the moment you run two. Needs a real job queue with persistent locking.
- **Postgres over SQLite.** Correct for a single-node internal tool; the wrong default the moment concurrent writes matter.

**Engineering**
- **Automated tests.** There are none. The outreach state machine, title gate, and reply classifier are pure, well-isolated functions and are the obvious first targets.
- **Code-split the frontend.** The bundle is ~2.9 MB (879 kB gzipped) in one chunk. Route-level lazy loading is low effort here.
- **Structured logging with request IDs.** Currently `console.log`, which is hard to trace across a multi-step scan → enrich → queue run.

**Product**
- **Audit log.** Activity is tracked per account, but there's no immutable record of who changed what.
- **Bulk operations.** Reassigning a departing operator's accounts is one-at-a-time today.
- **Deliverability guardrails** — per-mailbox daily caps and warmup pacing, beyond the current throttle.

---

## About this repository

This is a **public proof-of-work repository**, published for AI-builder review as part of my Razorpay AI Builders application.

It is a sanitized snapshot of an internal tool: real credentials, candidate records, client data, and outreach history have been removed, and the product branding has been genericized. The application logic, data model, and architecture are unchanged from what the team ran.
