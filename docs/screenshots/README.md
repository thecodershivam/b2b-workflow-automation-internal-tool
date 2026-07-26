# Screenshots

Place sanitized UI screenshots in this directory and link them from the main [README](../../README.md#screenshots).

## Suggested set

| Filename | Screen | What it should show |
|---|---|---|
| `overview.png` | Overview | KPI cards, pipeline funnel, activity feed |
| `candidate-detail.png` | Candidate detail | Record, CV variants, outreach history |
| `daily-queue.png` | Daily queue | The operator's ordered work queue |
| `cadences.png` | Cadences | Multi-touch sequence with day offsets |
| `replies.png` | Replies | Auto-classified inbound triage |
| `team-metrics.png` | Team metrics | Admin throughput and per-operator load |

## Before you capture

Screenshots are the easiest way to leak data that the code review missed. Capture against a **freshly seeded local database** containing placeholder records only.

Use:

- Names — `Candidate A`, `Recruiter A`, `Company A`
- Emails — `candidate@example.com`
- Phone numbers — `+10000000000`
- Company names — `Company A`, `Company B`

**Never commit a screenshot containing:**

- Real candidate or client names
- Real email addresses or phone numbers
- Real LinkedIn profile URLs
- Real resume content
- Real employer, recruiter, or outreach lists
- Message threads with real content
- Anything from a production or live environment

Check the browser tab title, sidebar, notification toasts, and window chrome too — data leaks from the edges of a screenshot as often as the middle.
