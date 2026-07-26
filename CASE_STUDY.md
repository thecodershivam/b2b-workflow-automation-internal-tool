# Case Study — B2B Workflow Automation Internal Tool

A short account of why this tool exists, the decisions behind it, and what it demonstrates.

---

## Why I built this

A recruitment operations team was hitting a ceiling that wasn't about effort. They were working hard and still losing work — follow-ups that never went out, replies nobody saw, accounts that quietly stalled.

The failure mode was interesting: no single dramatic breakage, just steady leakage. And critically, **the leakage was invisible**. Nobody could point at what had been missed, because nothing recorded what *should* have happened.

I built this to make the team's process explicit. Once every unit of work is a row with a status and a due date, "what got dropped?" becomes a query instead of an argument.

---

## The internal team problem

The team ran on three tools: a spreadsheet, a shared inbox, and memory.

That works up to a point. Past that point:

- Ownership was ambiguous. Two people would contact the same target, or nobody would.
- Context lived in whoever handled the account last. Handoffs lost information.
- The admin had no read on capacity. Load was distributed by feel, and the only signal that someone was overloaded was them saying so — or output quietly dropping.
- Nothing was auditable. "Did we follow up?" could not be answered.

The team didn't need better tooling for any *single* task. They needed the tasks connected.

---

## The workflow problem

Mapping the actual work surfaced the real issue: **the process was multi-day, but every tool they had was single-moment.**

A single account involves intake, CV work, role sourcing, first contact, follow-up on day 3, follow-up on day 7, follow-up on day 14, reply handling, and a weekly summary. A spreadsheet row represents *state*. It cannot represent *"this thing should happen on Thursday."*

So day-14 follow-ups depended entirely on someone remembering. At ten accounts that's manageable. At sixty it is not, and it degrades silently — the follow-up that never happened generates no error.

That reframed the build. The hard part was never storing candidate data. It was **modeling time**.

---

## Product decisions

**Model outreach as a state machine, not a flag.**
`draft → queued → scheduled → sent → replied`, with `scheduled` carrying a timestamp. This is the spine of the system. It gives an unambiguous answer to "what is due right now" and makes "sent" mean something verifiable.

**Let the system own "due."**
A background tick promotes scheduled follow-ups to queued when their time arrives. Nobody is reminded to do it. This single change is what made follow-ups reliable — any design where the human is the scheduler fails at volume.

**Queues first, dashboards second.**
The operator's home screen answers "what do I do next," in order. Aggregate metrics are a separate, admin-facing screen. Mixing the two produces a screen that looks informative and helps nobody act.

**Gate before scoring.**
Job sourcing returns a lot of near-misses. My first pass scored everything and sorted — which produced a long list where row 40 was still junk, and operators lost trust in the ranking. Moving the title-variant and company-blocklist filters *ahead* of scoring made the list short and every row plausible. It's also cheaper, since fewer rows reach the expensive path. Trust in a ranked list is fragile; one bad row near the top costs more than ten missing rows at the bottom.

**Run the cheap check first.**
Reply classification does a regex pass for out-of-office autoresponders before any AI call. A large fraction of inbound is exactly that, and paying a model call to identify it is waste.

**Template matrix over template list.**
Templates are keyed on contact type (recruiter / hiring manager / director+) × seniority band. A flat list forces one compromise tone for every recipient; the matrix keeps copy appropriate without an unmanageable template count.

**Every integration optional.**
Missing a vendor key disables that capability and nothing else. An internal tool that requires six third-party keys to boot doesn't survive contact with a real team.

---

## Core user flow

An operator's day:

1. Open the console. The daily queue shows what's due — new matches to review, outreach to send, replies to action.
2. Work the queue. Sends go through a throttled batch path.
3. Run a reply scan. Inbound is pre-sorted into `interested / not_now / not_interested / auto_reply / unclear`; only the first bucket needs real attention.
4. Run daily ops per active account: scan → enrich → queue. Tomorrow's work is now staged.
5. Tick off the SOP checklist. This is what makes the routine auditable.

The admin's view is different: roster, per-operator throughput, pipeline health, weekly reports with shareable tokenized links.

---

## Automation logic

**Cadence scheduling.** A cadence is a sequence of steps with day offsets and channels (email, LinkedIn connect, LinkedIn message). Enrolling an account materializes touch rows with concrete due dates. A scheduler tick promotes due rows into the send queue. Overlapping ticks are guarded against, since a large campaign can outlast the interval.

**Sourcing pipeline.** Adapters fetch roles → the title gate filters on role-title variants and company blocklists → survivors are scored against the account profile → matches land in a review queue. Gate first, score second — the ordering matters, per above.

**Reply ingestion.** Per-mailbox IMAP scan → regex autoresponder pre-check → AI classification for the remainder → categorized rows land in the triage queue.

**Send throttling.** Manual batch sends and scheduled campaigns go through one shared, throttled path. Two send paths would mean two sets of rate-limit bugs.

---

## Candidate management logic

Each record holds structured targeting data — titles, industries, locations, salary band, work mode, notice period, blocked companies — because sourcing and scoring run *against* these fields. Free-text notes would have made automation impossible.

An uploaded CV is parsed into structured sections, which then support role-targeted variants with ATS scores, PDF rendering, and automatic attachment of the right variant to outreach.

Records carry a lifecycle (`onboarding → active → paused → completed`) and an owning operator, which is what makes load visible and handoffs clean.

---

## Follow-up and status logic

This is the part the whole system exists for.

Every outreach row carries a status and, when scheduled, a due timestamp. Follow-ups are not reminders — they are **rows that already exist**, waiting for their date. The scheduler promotes them; the operator sends them.

The consequence is that the question "what got dropped?" has a real answer: query for overdue rows. Before, that question was unanswerable, which is precisely why work leaked.

The SOP checklist covers the human-judgment steps that can't be modeled as rows, giving per-operator, per-day completion records.

---

## AI-assisted build process

I built this with Claude Code as the primary tool. What that actually looked like:

- **Scaffolding** — route modules, the shadcn/ui component layer, Prisma schema iterations, and React Query hooks. High-volume, well-specified work.
- **Refactoring** — the outreach state machine changed shape several times as the cadence model firmed up. Fast, correct refactors across many call sites made it cheap to be wrong early.
- **Review** — using it as a reader on the growing schema and route surface to catch drift.

At runtime, Claude also does real work: CV parsing into structured sections, reply classification, and weekly-report drafting.

The honest split: AI made implementation fast enough that I could afford to restructure things when the first design was wrong. It did not decide *what* to build. Modeling time as scheduled rows, ordering the gate before the scorer, running the cheap classifier check first — those came from watching how the work actually failed, and they're what the codebase is shaped by.

---

## What this shows about my builder ability

**I model the problem, not the request.** The ask was "build us a tracker." The actual problem was that a multi-day process was being run with single-moment tools. Recognizing that is why the system is built around scheduled state rather than a nicer spreadsheet.

**I design for the operator.** Queues over dashboards, short trustworthy lists over long ranked ones. These come from caring whether the tool gets used on a busy day, not whether it demos well.

**I make cost-aware engineering calls.** Filtering before scoring and regex-before-AI are both correctness *and* cost decisions. I default to spending the cheap check first.

**I build for graceful degradation.** Every external dependency is optional. The app boots and is fully navigable with zero third-party keys.

**I ship, then keep an honest list.** This tool ran real operations. It also has plaintext mailbox passwords, an in-process scheduler that won't survive horizontal scaling, and no test suite — all documented in the README's "What I would improve next," with the security item first. Knowing exactly where the bodies are buried is part of having built it.
