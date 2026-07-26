import { prisma } from "../prisma";
import type { CadenceStep, CadenceAudience } from "../types";

// ── Built-in cadences ──
// These are seeded on boot (idempotent via name + clientId=null). Bumping
// CADENCE_VERSION will overwrite their content on next start.

const CADENCE_VERSION = 1;

interface BuiltInCadence {
  name: string;
  description: string;
  audience: CadenceAudience;
  totalDays: number;
  steps: CadenceStep[];
}

const BUILT_INS: BuiltInCadence[] = [
  {
    name: "Premium Executive · 21-day",
    description:
      "A 5-touch, multi-channel sequence designed for VP/CXO-level outreach. Lean, respectful, and high-context.",
    audience: "executive",
    totalDays: 21,
    steps: [
      {
        stepNumber: 1,
        dayOffset: 0,
        channel: "email",
        subjectTemplate: "Re: {company}'s next chapter",
        bodyTemplate:
          "Hi {dm_first_name},\n\nI lead {client_title} at {client_current_company}, where I've spent the last {client_years} years scaling teams through the kind of growth {company} is heading into.\n\nI've been following {company}'s trajectory — particularly the {company_signal}. Curious whether the leadership team is exploring senior hires this quarter. Happy to share a 1-pager on what I'd bring.\n\nBest,\n{client_name}",
        hint: "Lead with the company signal — funding round, new product, market move",
      },
      {
        stepNumber: 2,
        dayOffset: 3,
        channel: "linkedin_connect",
        bodyTemplate:
          "Hi {dm_first_name} — really enjoyed your recent post on {topic}. Sending a connection request from one operator to another.",
        hint: "Keep the connect note short — no pitch",
      },
      {
        stepNumber: 3,
        dayOffset: 7,
        channel: "email",
        subjectTemplate: "Quick follow-up · {company}",
        bodyTemplate:
          "Hi {dm_first_name},\n\nWanted to gently surface this back to the top. I know inbox load at your level is brutal. If hiring isn't a priority right now I'll happily go quiet — but if there's an early conversation worth having, I'm 30 minutes away.\n\n{client_name}",
        hint: "Short, deferential. Acknowledge their inbox.",
      },
      {
        stepNumber: 4,
        dayOffset: 14,
        channel: "linkedin_message",
        bodyTemplate:
          "Hi {dm_first_name}, thanks for connecting. I sent a note over email last week about a potential leadership conversation at {company}. If it's not the right time, no worries — would still love to be a useful resource down the road.",
        hint: "Bridges email and LinkedIn — references the email so they remember",
      },
      {
        stepNumber: 5,
        dayOffset: 21,
        channel: "email",
        subjectTemplate: "Closing the loop · {company}",
        bodyTemplate:
          "Hi {dm_first_name},\n\nClosing this out so it doesn't keep cluttering your inbox. If anything changes on the leadership-hiring side at {company} this year, my door is always open.\n\nWishing the team a strong quarter.\n\n{client_name}",
        hint: "The 'permission to close' email — surprisingly high reply rate",
      },
    ],
  },
  {
    name: "Hiring Manager · 30-day",
    description:
      "A 6-touch sequence for IC-to-mid-level roles. Higher volume, less reverence, more specificity about the role.",
    audience: "hiring_manager",
    totalDays: 30,
    steps: [
      {
        stepNumber: 1,
        dayOffset: 0,
        channel: "email",
        subjectTemplate: "{client_title} interested in {company}",
        bodyTemplate:
          "Hi {dm_first_name},\n\nI'm a {client_title} with {client_years} years of experience at {client_current_company}. Saw {company} is growing the team and wanted to put my hat in.\n\nA quick read of why I'd be a strong fit:\n• {client_strength_1}\n• {client_strength_2}\n• {client_strength_3}\n\nCV attached. Open to a quick 15-min chat next week.\n\n{client_name}",
        hint: "Three bullets that map to the JD",
      },
      {
        stepNumber: 2,
        dayOffset: 4,
        channel: "linkedin_connect",
        bodyTemplate:
          "Hi {dm_first_name}, just sent you a note about a role at {company}. Connecting in case email gets buried.",
      },
      {
        stepNumber: 3,
        dayOffset: 7,
        channel: "email",
        subjectTemplate: "Re: {client_title} interested in {company}",
        bodyTemplate:
          "Hi {dm_first_name},\n\nBumping the thread in case my note didn't make it through. Have you had a chance to review?\n\nHappy to send specific work samples if that helps a yes/no decision.\n\n{client_name}",
        hint: "Bump email — short and explicit ask",
      },
      {
        stepNumber: 4,
        dayOffset: 14,
        channel: "linkedin_message",
        bodyTemplate:
          "Hi {dm_first_name}, following up here as well. I know you're slammed — even a quick 'not now' would help me plan. Appreciate you.",
      },
      {
        stepNumber: 5,
        dayOffset: 21,
        channel: "email",
        subjectTemplate: "New angle on {company}",
        bodyTemplate:
          "Hi {dm_first_name},\n\nWanted to try a different angle. I recently delivered {client_recent_win} which I think maps directly to what {company} is solving with {company_initiative}. Worth a 15-min chat?\n\n{client_name}",
        hint: "New value angle — fresh hook for a tired thread",
      },
      {
        stepNumber: 6,
        dayOffset: 30,
        channel: "email",
        subjectTemplate: "Last note · {company}",
        bodyTemplate:
          "Hi {dm_first_name},\n\nClosing this out from my side. If timing changes or another role opens later this year, I'd love to be considered.\n\nThanks for your time,\n{client_name}",
      },
    ],
  },
  {
    name: "Founder/Director · 14-day",
    description:
      "Short, sharp, founder-to-founder energy. 4 touches across two weeks for hot leads and warm-intro paths.",
    audience: "founder_director",
    totalDays: 14,
    steps: [
      {
        stepNumber: 1,
        dayOffset: 0,
        channel: "email",
        subjectTemplate: "{client_name} → {company}",
        bodyTemplate:
          "Hi {dm_first_name},\n\nShort one. I'm {client_name} — {client_title} at {client_current_company}. I think there's a real overlap between what you're building at {company} and where I've been spending the last {client_years} years.\n\nWorth 20 minutes next week?\n\n{client_name}",
        hint: "Lead with mutual value — no fluff",
      },
      {
        stepNumber: 2,
        dayOffset: 0,
        channel: "linkedin_connect",
        bodyTemplate:
          "Hi {dm_first_name}, just emailed you. Connecting in parallel — figured one of these would catch you.",
        hint: "Same-day connect to compound reach",
      },
      {
        stepNumber: 3,
        dayOffset: 4,
        channel: "email",
        subjectTemplate: "Re: {client_name} → {company}",
        bodyTemplate:
          "Hi {dm_first_name},\n\nBumping. If you'd rather route this to someone on the team, happy to take the conversation there instead.\n\n{client_name}",
      },
      {
        stepNumber: 4,
        dayOffset: 14,
        channel: "linkedin_message",
        bodyTemplate:
          "Hi {dm_first_name}, closing this out — would still love to chat whenever the timing is right. Best of luck with {company_initiative}.",
        hint: "Soft breakup that leaves the door open",
      },
    ],
  },
];

export async function seedBuiltInCadences(): Promise<void> {
  for (const c of BUILT_INS) {
    // SQLite treats NULLs as distinct in unique constraints, so use findFirst
    // for global (clientId=null) built-ins.
    const found = await prisma.cadence.findFirst({
      where: { name: c.name, clientId: null },
    });

    if (!found) {
      await prisma.cadence.create({
        data: {
          name: c.name,
          description: c.description,
          audience: c.audience,
          totalDays: c.totalDays,
          steps: JSON.stringify(c.steps),
          isBuiltIn: true,
          version: CADENCE_VERSION,
          clientId: null,
        },
      });
      continue;
    }

    if (found.version !== CADENCE_VERSION) {
      await prisma.cadence.update({
        where: { id: found.id },
        data: {
          description: c.description,
          audience: c.audience,
          totalDays: c.totalDays,
          steps: JSON.stringify(c.steps),
          version: CADENCE_VERSION,
        },
      });
    }
  }
}

export function parseCadenceSteps(stepsJson: string): CadenceStep[] {
  try {
    const parsed = JSON.parse(stepsJson);
    if (Array.isArray(parsed)) {
      return parsed as CadenceStep[];
    }
  } catch {
    // fall through
  }
  return [];
}
