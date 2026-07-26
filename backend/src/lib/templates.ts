import { prisma } from "../prisma";

// ── DM categorization ──
// Maps a decision-maker's title to one of 4 buckets. Order matters: check the
// most specific (senior leadership) before more permissive patterns so e.g.
// "VP of Engineering" matches director_plus, not hiring_manager.

export type DmCategory = "recruiter" | "hiring_manager" | "director_plus" | "generic";
export type SeniorityBand = "early" | "mid" | "senior" | "any";

export function categorizeDM(title: string | null | undefined): DmCategory {
  if (!title) return "generic";
  const t = title.toLowerCase();

  if (
    /\b(recruit\w*|talent|sourc(er|ing)|\bta\b|\bhr\b|people\s+ops|head\s+of\s+people|hiring\s+partner|hr\s+business\s+partner|hrbp)\b/.test(
      t
    )
  ) {
    return "recruiter";
  }
  if (
    /\b(vp|svp|evp|chief|c[teofp]o|director|head\s+of|founder|managing\s+partner|general\s+partner)\b/.test(
      t
    )
  ) {
    return "director_plus";
  }
  if (/\b(manager|hiring\s+manager|engineering\s+lead|team\s+lead|tech\s+lead|group\s+lead)\b/.test(t)) {
    return "hiring_manager";
  }
  return "generic";
}

// Derive seniority band from years of experience. Used to pick a template
// whose tone matches the candidate's career stage.
export function seniorityFromYears(years: number | null | undefined): SeniorityBand {
  if (years === null || years === undefined) return "mid";
  if (years <= 3) return "early";
  if (years <= 8) return "mid";
  return "senior";
}

// ── Slot rendering ──
export type TemplateSlots = Record<string, string | null | undefined>;

export function renderTemplate(template: string, slots: TemplateSlots): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const v = slots[key];
    return v != null && v !== "" ? String(v) : "";
  });
}

// ── Built-in template seeds ──
// Bump SEED_VERSION when editing template content below and the seeder will
// re-upsert. Per-client overrides (clientId != null) are never touched.
const SEED_VERSION = 3;

interface BuiltInTemplate {
  kind: string;
  dmCategory: DmCategory;
  seniorityBand: SeniorityBand;
  name: string;
  subjectTemplate: string;
  bodyTemplate: string;
}

// CV is auto-attached to every outreach — templates never offer to "send" it.
// They may briefly reference the attached CV but should not make CV sharing
// the call-to-action. The CTA is always a short conversation.

const SENIORITY_LABEL: Record<SeniorityBand, string> = {
  early: "Early career",
  mid: "Mid level",
  senior: "Senior",
  any: "Any",
};

// ─── Initial-email "dm_variant" templates ───
const DM_VARIANT_TEMPLATES: BuiltInTemplate[] = [
  // === Recruiter ===
  {
    kind: "dm_variant",
    dmCategory: "recruiter",
    seniorityBand: "early",
    name: "Recruiter — Early career intro",
    subjectTemplate: "Application: {{job_title}} — {{candidate_name}}",
    bodyTemplate: `Hi {{target_first_name}},

I saw the {{job_title}} opening at {{target_company}} and wanted to put my application in front of you directly. My CV is attached for your review.

I'm currently {{candidate_role}} and the responsibilities in the JD line up with the work I've been growing into. I'm available for interviews on short notice and would be glad to talk through how my background fits.

If this role is already moving forward, I'd welcome being considered for other early-career openings on your desk.

Thanks for your time,
{{candidate_name}}`,
  },
  {
    kind: "dm_variant",
    dmCategory: "recruiter",
    seniorityBand: "mid",
    name: "Recruiter — Mid level intro",
    subjectTemplate: "Interested in {{job_title}} — {{candidate_name}}",
    bodyTemplate: `Hi {{target_first_name}},

I came across the {{job_title}} role at {{target_company}} and wanted to reach out directly given how full recruiter queues get. CV is attached.

A bit of context: I'm {{candidate_role}} and the JD overlaps closely with what I've been delivering — same scope, same kind of stakeholders. I can move quickly on screens and would value a short call to walk you through where I'd fit best.

If now isn't the right window, happy to be kept in mind for similar roles.

Best,
{{candidate_name}}`,
  },
  {
    kind: "dm_variant",
    dmCategory: "recruiter",
    seniorityBand: "senior",
    name: "Recruiter — Senior intro",
    subjectTemplate: "{{job_title}} at {{target_company}} — {{candidate_name}}",
    bodyTemplate: `Hi {{target_first_name}},

Putting my hat in the ring for the {{job_title}} role at {{target_company}}. CV attached.

I'm {{candidate_role}} and have spent the last several years owning the exact problem space the JD describes. Happy to share specific outcomes, named references, or jump on a brief call at whatever level of detail your process needs.

Open to discussing band, location and timing in the same conversation.

Regards,
{{candidate_name}}`,
  },

  // === Hiring manager ===
  {
    kind: "dm_variant",
    dmCategory: "hiring_manager",
    seniorityBand: "early",
    name: "Hiring manager — Early career intro",
    subjectTemplate: "Application for {{job_title}} on your team",
    bodyTemplate: `Hi {{target_first_name}},

I applied to the {{job_title}} opening on your team at {{target_company}} and wanted to reach out so my application doesn't get lost in the queue. CV is attached.

I'm currently {{candidate_role}} and the work described in the JD is exactly the direction I'm pushing my skills in. I learn fast, take ownership early, and would value the chance to show that in even a 15-minute conversation.

Thanks for considering it,
{{candidate_name}}`,
  },
  {
    kind: "dm_variant",
    dmCategory: "hiring_manager",
    seniorityBand: "mid",
    name: "Hiring manager — Mid level intro",
    subjectTemplate: "Quick note on the {{job_title}} role",
    bodyTemplate: `Hi {{target_first_name}},

I spotted the {{job_title}} opening on your team and wanted to reach out directly rather than relying only on the formal queue. CV attached.

I'm {{candidate_role}} and have been working on the same kinds of problems described in the JD — comparable scope, similar stack, similar stakeholders. Without making this a pitch, 15 minutes should be enough for both of us to know whether there's a real fit.

Best,
{{candidate_name}}`,
  },
  {
    kind: "dm_variant",
    dmCategory: "hiring_manager",
    seniorityBand: "senior",
    name: "Hiring manager — Senior intro",
    subjectTemplate: "{{job_title}} — short intro",
    bodyTemplate: `Hi {{target_first_name}},

The {{job_title}} role on your team caught my attention. I'm currently {{candidate_role}}, and the problems in the JD are ones I've owned end-to-end over the last several years. CV attached.

If it's useful, I can come into a first conversation with two or three concrete outcomes from my current scope that map directly to what your team needs next.

Open to a 15–20 minute window whenever suits.

Best,
{{candidate_name}}`,
  },

  // === Director+ ===
  {
    kind: "dm_variant",
    dmCategory: "director_plus",
    seniorityBand: "early",
    name: "Director+ — Early career intro",
    subjectTemplate: "{{job_title}} at {{target_company}} — quick intro",
    bodyTemplate: `Hi {{target_first_name}},

I realise leaders at your level get a lot of these notes, so I'll keep it short. I'm applying for the {{job_title}} role on your org and wanted to introduce myself directly. CV attached.

I'm {{candidate_role}}, early in my career but already focused on the problem space your team works in. I'd value any pointer towards the right person on your side — or a brief chat about how your team thinks about hiring at this level.

Thank you,
{{candidate_name}}`,
  },
  {
    kind: "dm_variant",
    dmCategory: "director_plus",
    seniorityBand: "mid",
    name: "Director+ — Mid level intro",
    subjectTemplate: "{{job_title}} at {{target_company}} — brief intro",
    bodyTemplate: `Hi {{target_first_name}},

Keeping this short — I know your inbox is full. I'm applying for the {{job_title}} role in your org and wanted to introduce myself directly. CV is attached.

I'm {{candidate_role}}, and the direction your team is moving in lines up closely with where I've been investing my own work. A 15-minute conversation would surface quickly whether there's a real overlap to pursue.

Warm regards,
{{candidate_name}}`,
  },
  {
    kind: "dm_variant",
    dmCategory: "director_plus",
    seniorityBand: "senior",
    name: "Director+ — Senior intro",
    subjectTemplate: "{{job_title}} — {{candidate_name}}",
    bodyTemplate: `Hi {{target_first_name}},

Brief and direct: the {{job_title}} mandate at {{target_company}} maps almost exactly to where I've taken my last role as {{candidate_role}}. CV attached.

Where I think I can move the needle for your org is something I'd rather discuss than write — happy to anchor to a 20-minute slot at your convenience, and to share specifics on team scope, outcomes and references then.

Warm regards,
{{candidate_name}}`,
  },

  // === Generic ===
  {
    kind: "dm_variant",
    dmCategory: "generic",
    seniorityBand: "early",
    name: "Generic — Early career intro",
    subjectTemplate: "Interested in {{job_title}} at {{target_company}}",
    bodyTemplate: `Hi {{target_first_name}},

I came across the {{job_title}} role at {{target_company}} and wanted to reach out directly. CV is attached.

I'm currently {{candidate_role}} and this is exactly the kind of opening I'm aiming for at this stage of my career. I'd value a short conversation to understand what the team is looking for and where I might fit in.

Thanks for your time,
{{candidate_name}}`,
  },
  {
    kind: "dm_variant",
    dmCategory: "generic",
    seniorityBand: "mid",
    name: "Generic — Mid level intro",
    subjectTemplate: "Interested in {{job_title}} at {{target_company}}",
    bodyTemplate: `Hi {{target_first_name}},

I came across the {{job_title}} role at {{target_company}} and wanted to reach out directly. CV is attached.

I'm {{candidate_role}} and my background lines up well with the responsibilities in the JD. A short call would let me understand the team's priorities and walk through where I'd be most useful.

Thanks for your time,
{{candidate_name}}`,
  },
  {
    kind: "dm_variant",
    dmCategory: "generic",
    seniorityBand: "senior",
    name: "Generic — Senior intro",
    subjectTemplate: "{{job_title}} at {{target_company}}",
    bodyTemplate: `Hi {{target_first_name}},

Reaching out directly on the {{job_title}} role at {{target_company}}. CV attached.

I'm {{candidate_role}} with several years owning this exact problem space. I'd value 15 minutes to understand what success looks like in the first 6–12 months and to share where my track record would translate most cleanly.

Best,
{{candidate_name}}`,
  },
];

const FOLLOWUP_TEMPLATES: BuiltInTemplate[] = [
  // ─── Follow-up #1 (day 3) — polite check-in ───
  // Recruiter
  {
    kind: "followup1",
    dmCategory: "recruiter",
    seniorityBand: "early",
    name: "Recruiter — Day 3 nudge (early)",
    subjectTemplate: "Re: {{original_subject}}",
    bodyTemplate: `Hi {{target_first_name}},

Just floating my earlier note back up in case it slipped past. I'm still very interested in the {{job_title}} opening at {{target_company}} and would welcome a chance to talk through fit.

Thanks for your time,
{{candidate_name}}`,
  },
  {
    kind: "followup1",
    dmCategory: "recruiter",
    seniorityBand: "mid",
    name: "Recruiter — Day 3 nudge (mid)",
    subjectTemplate: "Re: {{original_subject}}",
    bodyTemplate: `Hi {{target_first_name}},

Quick nudge on my note from earlier this week. I'm still very interested in the {{job_title}} role at {{target_company}}, and happy to make screens easy on your side — references, focused walkthrough, anything that helps shortlist.

If a different role on your desk is a better fit, happy to discuss that too.

Best,
{{candidate_name}}`,
  },
  {
    kind: "followup1",
    dmCategory: "recruiter",
    seniorityBand: "senior",
    name: "Recruiter — Day 3 nudge (senior)",
    subjectTemplate: "Re: {{original_subject}}",
    bodyTemplate: `Hi {{target_first_name}},

Floating my note from earlier this week back up. Still strongly interested in the {{job_title}} role — happy to slot into your process at whatever stage works (intro call, panel, direct to hiring manager).

Regards,
{{candidate_name}}`,
  },
  // Hiring manager
  {
    kind: "followup1",
    dmCategory: "hiring_manager",
    seniorityBand: "early",
    name: "Hiring manager — Day 3 nudge (early)",
    subjectTemplate: "Re: {{original_subject}}",
    bodyTemplate: `Hi {{target_first_name}},

Wanted to gently bring my earlier note back up — I know inboxes move fast. I'm still really keen on the {{job_title}} role and happy to make a first conversation easy on your side, any 15-minute slot that works.

Thanks,
{{candidate_name}}`,
  },
  {
    kind: "followup1",
    dmCategory: "hiring_manager",
    seniorityBand: "mid",
    name: "Hiring manager — Day 3 nudge (mid)",
    subjectTemplate: "Re: {{original_subject}}",
    bodyTemplate: `Hi {{target_first_name}},

Quick follow-up on my earlier note. One add: in my current role as {{candidate_role}} I've been close to the exact problems described in the {{job_title}} JD, and a short conversation should surface clearly whether there's a fit worth pursuing.

Happy to work around your calendar.

Best,
{{candidate_name}}`,
  },
  {
    kind: "followup1",
    dmCategory: "hiring_manager",
    seniorityBand: "senior",
    name: "Hiring manager — Day 3 nudge (senior)",
    subjectTemplate: "Re: {{original_subject}}",
    bodyTemplate: `Hi {{target_first_name}},

Brief follow-up. If a short conversation on the {{job_title}} role is worth your time, I'd come ready with two or three outcomes from my current scope as {{candidate_role}} that map directly to what your team needs next.

Open to 20 minutes whenever suits.

Best,
{{candidate_name}}`,
  },
  // Director+
  {
    kind: "followup1",
    dmCategory: "director_plus",
    seniorityBand: "early",
    name: "Director+ — Day 3 nudge (early)",
    subjectTemplate: "Re: {{original_subject}}",
    bodyTemplate: `Hi {{target_first_name}},

Following up on my earlier note re: the {{job_title}} role. I know your time is tight — even a pointer towards the right person on your side would help me a great deal.

Warm regards,
{{candidate_name}}`,
  },
  {
    kind: "followup1",
    dmCategory: "director_plus",
    seniorityBand: "mid",
    name: "Director+ — Day 3 nudge (mid)",
    subjectTemplate: "Re: {{original_subject}}",
    bodyTemplate: `Hi {{target_first_name}},

Quick follow-up on the {{job_title}} role. I realise leaders at your level are pulled in many directions, so I'll keep it short — a 15-minute conversation should make it obvious whether there's a real fit worth pursuing.

Would any slot next week work?

Warm regards,
{{candidate_name}}`,
  },
  {
    kind: "followup1",
    dmCategory: "director_plus",
    seniorityBand: "senior",
    name: "Director+ — Day 3 nudge (senior)",
    subjectTemplate: "Re: {{original_subject}}",
    bodyTemplate: `Hi {{target_first_name}},

Following up briefly on the {{job_title}} mandate. If 20 minutes on the calendar would be useful — on scope, comp, timing or anything else — happy to anchor to whatever slot works on your side.

Warm regards,
{{candidate_name}}`,
  },
  // Generic
  {
    kind: "followup1",
    dmCategory: "generic",
    seniorityBand: "early",
    name: "Generic — Day 3 nudge (early)",
    subjectTemplate: "Re: {{original_subject}}",
    bodyTemplate: `Hi {{target_first_name}},

Bringing my earlier note back to the top. I'm genuinely interested in the {{job_title}} opportunity at {{target_company}} and would value even a short conversation.

Thanks,
{{candidate_name}}`,
  },
  {
    kind: "followup1",
    dmCategory: "generic",
    seniorityBand: "mid",
    name: "Generic — Day 3 nudge (mid)",
    subjectTemplate: "Re: {{original_subject}}",
    bodyTemplate: `Hi {{target_first_name}},

Floating my earlier note back up. Still very interested in the {{job_title}} role at {{target_company}} and happy to work around your calendar for a short conversation.

Best,
{{candidate_name}}`,
  },
  {
    kind: "followup1",
    dmCategory: "generic",
    seniorityBand: "senior",
    name: "Generic — Day 3 nudge (senior)",
    subjectTemplate: "Re: {{original_subject}}",
    bodyTemplate: `Hi {{target_first_name}},

Quick follow-up on the {{job_title}} role at {{target_company}}. Happy to slot into your process at whatever level makes sense.

Regards,
{{candidate_name}}`,
  },

  // ─── Follow-up #2 (day 7) — final short nudge ───
  // Recruiter
  {
    kind: "followup2",
    dmCategory: "recruiter",
    seniorityBand: "early",
    name: "Recruiter — Day 7 close (early)",
    subjectTemplate: "Closing the loop — {{job_title}}",
    bodyTemplate: `Hi {{target_first_name}},

This will be my last note on the {{job_title}} role — don't want to crowd your inbox.

If it's still open and a quick chat would help, I'm here. If you've moved in another direction, no problem at all, and I'd love to stay in touch for future openings.

Thanks,
{{candidate_name}}`,
  },
  {
    kind: "followup2",
    dmCategory: "recruiter",
    seniorityBand: "mid",
    name: "Recruiter — Day 7 close (mid)",
    subjectTemplate: "Closing the loop — {{job_title}}",
    bodyTemplate: `Hi {{target_first_name}},

Last note from me on the {{job_title}} role — I'll stop following up after this.

If it's still open and you'd like to chat, I'm here. If it's closed or going another way, completely understood — keep me in mind for adjacent openings on your desk.

Best,
{{candidate_name}}`,
  },
  {
    kind: "followup2",
    dmCategory: "recruiter",
    seniorityBand: "senior",
    name: "Recruiter — Day 7 close (senior)",
    subjectTemplate: "Closing the loop — {{job_title}}",
    bodyTemplate: `Hi {{target_first_name}},

Final note on the {{job_title}} role. If it's still live, I'd value a short conversation. If not, glad to be considered for any adjacent senior openings you have.

Regards,
{{candidate_name}}`,
  },
  // Hiring manager
  {
    kind: "followup2",
    dmCategory: "hiring_manager",
    seniorityBand: "early",
    name: "Hiring manager — Day 7 close (early)",
    subjectTemplate: "Closing the loop — {{job_title}}",
    bodyTemplate: `Hi {{target_first_name}},

Last nudge, I promise. If the {{job_title}} seat is still open and a short intro would help, I'd value the conversation. If timing isn't right, completely understood — happy to stay in touch.

Thanks,
{{candidate_name}}`,
  },
  {
    kind: "followup2",
    dmCategory: "hiring_manager",
    seniorityBand: "mid",
    name: "Hiring manager — Day 7 close (mid)",
    subjectTemplate: "Closing the loop — {{job_title}}",
    bodyTemplate: `Hi {{target_first_name}},

I'll stop the follow-ups after this. If the {{job_title}} seat is still open and worth a 15-minute chat, I'd love the conversation. If not, no problem at all.

Best,
{{candidate_name}}`,
  },
  {
    kind: "followup2",
    dmCategory: "hiring_manager",
    seniorityBand: "senior",
    name: "Hiring manager — Day 7 close (senior)",
    subjectTemplate: "Closing the loop — {{job_title}}",
    bodyTemplate: `Hi {{target_first_name}},

Final note. If the {{job_title}} role is still live, I'd value a 20-minute conversation. If you've gone in another direction, no problem at all — and I'd welcome reconnecting on future scope.

Best,
{{candidate_name}}`,
  },
  // Director+
  {
    kind: "followup2",
    dmCategory: "director_plus",
    seniorityBand: "early",
    name: "Director+ — Day 7 close (early)",
    subjectTemplate: "Closing the loop — {{job_title}}",
    bodyTemplate: `Hi {{target_first_name}},

A final, short note. If a brief conversation would be useful, I'd welcome it. Otherwise no problem at all, and thank you for taking the time to consider my application.

Warm regards,
{{candidate_name}}`,
  },
  {
    kind: "followup2",
    dmCategory: "director_plus",
    seniorityBand: "mid",
    name: "Director+ — Day 7 close (mid)",
    subjectTemplate: "Closing the loop — {{job_title}}",
    bodyTemplate: `Hi {{target_first_name}},

A final, brief note. If a short conversation on the {{job_title}} role would still be useful, I'd welcome it. If not, completely understood.

Warm regards,
{{candidate_name}}`,
  },
  {
    kind: "followup2",
    dmCategory: "director_plus",
    seniorityBand: "senior",
    name: "Director+ — Day 7 close (senior)",
    subjectTemplate: "Closing the loop — {{job_title}}",
    bodyTemplate: `Hi {{target_first_name}},

Last note. If a 20-minute conversation on the {{job_title}} mandate would be useful, happy to anchor to your calendar. Otherwise, my thanks for considering the note.

Warm regards,
{{candidate_name}}`,
  },
  // Generic
  {
    kind: "followup2",
    dmCategory: "generic",
    seniorityBand: "early",
    name: "Generic — Day 7 close (early)",
    subjectTemplate: "Closing the loop — {{job_title}}",
    bodyTemplate: `Hi {{target_first_name}},

Last note from me on the {{job_title}} opportunity. Still keen if it's open — and wishing you and the team well either way.

Thanks,
{{candidate_name}}`,
  },
  {
    kind: "followup2",
    dmCategory: "generic",
    seniorityBand: "mid",
    name: "Generic — Day 7 close (mid)",
    subjectTemplate: "Closing the loop — {{job_title}}",
    bodyTemplate: `Hi {{target_first_name}},

Final note on the {{job_title}} role at {{target_company}}. If it's still open, I'd value a quick chat. If not, no problem at all — wishing you and the team well.

Thanks,
{{candidate_name}}`,
  },
  {
    kind: "followup2",
    dmCategory: "generic",
    seniorityBand: "senior",
    name: "Generic — Day 7 close (senior)",
    subjectTemplate: "Closing the loop — {{job_title}}",
    bodyTemplate: `Hi {{target_first_name}},

Last note on the {{job_title}} role. Happy to fit a short conversation in if it's still live. Otherwise, all the best with the search.

Regards,
{{candidate_name}}`,
  },
];

// ── Slot builder ──
interface OutreachLike {
  client: { fullName: string; currentRole?: string | null };
  jobMatch?: { jobTitle: string; company: string } | null;
  targetName: string;
  targetTitle?: string | null;
  targetCompany?: string | null;
  subject?: string | null;
}

export function buildSlotsFromOutreach(o: OutreachLike): TemplateSlots {
  const candidateFirst = o.client.fullName.split(/\s+/)[0] ?? o.client.fullName;
  const targetFirst = o.targetName.split(/\s+/)[0] ?? o.targetName;
  return {
    candidate_name: o.client.fullName,
    candidate_first_name: candidateFirst,
    candidate_role: o.client.currentRole ?? "professional",
    target_name: o.targetName,
    target_first_name: targetFirst,
    target_title: o.targetTitle ?? "",
    target_company: o.targetCompany ?? o.jobMatch?.company ?? "",
    job_title: o.jobMatch?.jobTitle ?? "",
    original_subject: o.subject ?? "",
  };
}

// ── Template lookup ──
// Resolve a template by (kind, dmCategory, seniorityBand) with client override
// fallthrough. Lookup order:
//  1. client + exact seniority
//  2. client + "any" band
//  3. global + exact seniority
//  4. global + "any" band
//  5. global + generic dm category + exact seniority
//  6. global + generic dm category + "any" band
export async function getTemplate(opts: {
  kind: string;
  dmCategory: DmCategory;
  clientId: string;
  seniorityBand?: SeniorityBand;
}): Promise<{ subjectTemplate: string; bodyTemplate: string } | null> {
  const { kind, dmCategory, clientId, seniorityBand = "mid" } = opts;

  const tiers: Array<{ clientId: string | null; dmCategory: DmCategory; seniorityBand: SeniorityBand }> = [
    { clientId, dmCategory, seniorityBand },
    { clientId, dmCategory, seniorityBand: "any" },
    { clientId: null, dmCategory, seniorityBand },
    { clientId: null, dmCategory, seniorityBand: "any" },
  ];
  if (dmCategory !== "generic") {
    tiers.push(
      { clientId: null, dmCategory: "generic", seniorityBand },
      { clientId: null, dmCategory: "generic", seniorityBand: "any" }
    );
  }

  for (const where of tiers) {
    const row = await prisma.emailTemplate.findFirst({ where: { kind, ...where } });
    if (row) {
      return { subjectTemplate: row.subjectTemplate, bodyTemplate: row.bodyTemplate };
    }
  }
  return null;
}

// ── Seeding ──
// Idempotent. Safe to call on every backend startup. Will re-upsert builtin
// templates when SEED_VERSION is bumped above the version stored in the DB.
export async function seedBuiltInTemplates(): Promise<void> {
  // Sweep: when SEED_VERSION advances past v2, the older "any"-band builtins
  // are superseded by per-seniority variants. Remove stale built-ins (only
  // version<SEED_VERSION rows that are still seniorityBand="any") so the
  // library page doesn't show duplicates.
  await prisma.emailTemplate.deleteMany({
    where: {
      isBuiltIn: true,
      clientId: null,
      seniorityBand: "any",
      version: { lt: SEED_VERSION },
    },
  });

  const all = [...FOLLOWUP_TEMPLATES, ...DM_VARIANT_TEMPLATES];
  for (const t of all) {
    const existing = await prisma.emailTemplate.findFirst({
      where: {
        kind: t.kind,
        dmCategory: t.dmCategory,
        seniorityBand: t.seniorityBand,
        clientId: null,
      },
    });

    if (!existing) {
      await prisma.emailTemplate.create({
        data: {
          kind: t.kind,
          dmCategory: t.dmCategory,
          seniorityBand: t.seniorityBand,
          name: t.name,
          subjectTemplate: t.subjectTemplate,
          bodyTemplate: t.bodyTemplate,
          isBuiltIn: true,
          version: SEED_VERSION,
          clientId: null,
        },
      });
    } else if (existing.isBuiltIn && existing.version < SEED_VERSION) {
      await prisma.emailTemplate.update({
        where: { id: existing.id },
        data: {
          name: t.name,
          subjectTemplate: t.subjectTemplate,
          bodyTemplate: t.bodyTemplate,
          version: SEED_VERSION,
        },
      });
    }
  }
}

// Default built-in lookup — used by the "reset to default" UI action to
// restore a built-in's seeded content even after a CSM edited it.
export function findBuiltInDefault(
  kind: string,
  dmCategory: DmCategory,
  seniorityBand: SeniorityBand
): { subjectTemplate: string; bodyTemplate: string; name: string } | null {
  const all = [...FOLLOWUP_TEMPLATES, ...DM_VARIANT_TEMPLATES];
  const match = all.find(
    (t) => t.kind === kind && t.dmCategory === dmCategory && t.seniorityBand === seniorityBand
  );
  return match
    ? {
        subjectTemplate: match.subjectTemplate,
        bodyTemplate: match.bodyTemplate,
        name: match.name,
      }
    : null;
}

export { SENIORITY_LABEL };
