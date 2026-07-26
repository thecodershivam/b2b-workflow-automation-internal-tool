import { z } from "zod";

// ============= USER / CSM =============

export const UserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  image: z.string().nullable().optional(),
  role: z.string().default("csm"),
});
export type User = z.infer<typeof UserSchema>;

// ============= CLIENT =============

export const ClientStatusSchema = z.enum(["onboarding", "active", "paused", "completed"]);
export type ClientStatus = z.infer<typeof ClientStatusSchema>;

export const WorkModeSchema = z.enum(["remote", "hybrid", "onsite", "any"]);
export type WorkMode = z.infer<typeof WorkModeSchema>;

export const ClientSchema = z.object({
  id: z.string(),
  publicSlug: z.string(),
  fullName: z.string(),
  email: z.string(),
  phone: z.string().nullable().optional(),
  whatsapp: z.string().nullable().optional(),
  currentRole: z.string().nullable().optional(),
  currentCompany: z.string().nullable().optional(),
  yearsExperience: z.number().nullable().optional(),
  location: z.string().nullable().optional(),
  linkedinUrl: z.string().nullable().optional(),
  gmailEmail: z.string().nullable().optional(),
  status: z.string(),
  packageType: z.string().nullable().optional(),
  tier: z.string().default("standard"),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  employmentStatus: z.string().nullable().optional(),
  currentCtc: z.number().nullable().optional(),
  parsedCv: z.string().nullable().optional(),
  targetRoles: z.string().nullable().optional(),
  targetIndustries: z.string().nullable().optional(),
  targetLocations: z.string().nullable().optional(),
  targetCompanies: z.string().nullable().optional(),
  minSalaryLpa: z.number().nullable().optional(),
  maxSalaryLpa: z.number().nullable().optional(),
  workMode: z.string().nullable().optional(),
  noticePeriod: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  assignedCsmId: z.string().nullable().optional(),
  assignedCsm: UserSchema.nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Client = z.infer<typeof ClientSchema>;

export const CreateClientSchema = z.object({
  fullName: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional(),
  whatsapp: z.string().optional(),
  currentRole: z.string().optional(),
  currentCompany: z.string().optional(),
  yearsExperience: z.number().optional(),
  location: z.string().optional(),
  linkedinUrl: z.string().optional(),
  gmailEmail: z.string().optional(),
  packageType: z.string().optional(),
  assignedCsmId: z.string().optional(),
  originalCvText: z.string().optional(),
  parsedCv: z.string().optional(),
  employmentStatus: z.string().optional(),
  currentCtc: z.number().optional(),
});

export const TierSchema = z.enum(["standard", "premium"]);
export type Tier = z.infer<typeof TierSchema>;

export const UpdateClientSchema = CreateClientSchema.partial().extend({
  status: ClientStatusSchema.optional(),
  tier: TierSchema.optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  targetRoles: z.array(z.string()).optional(),
  targetIndustries: z.array(z.string()).optional(),
  targetLocations: z.array(z.string()).optional(),
  targetCompanies: z.array(z.string()).optional(),
  blockedCompanies: z.array(z.string()).optional(),
  skills: z.array(z.string()).optional(),
  employmentType: z.array(z.string()).optional(),
  seniority: z.string().optional(),
  minSalaryLpa: z.number().optional(),
  maxSalaryLpa: z.number().optional(),
  workMode: WorkModeSchema.optional(),
  noticePeriod: z.string().optional(),
  notes: z.string().optional(),
  originalCvText: z.string().optional(),
});

// ============= CV VARIANT =============

export const StructuredCvSchema = z.object({
  fullName: z.string(),
  title: z.string(),
  contact: z.object({
    phone: z.string().optional(),
    email: z.string().optional(),
    linkedin: z.string().optional(),
    location: z.string().optional(),
  }),
  summary: z.string(),
  skillSections: z.array(z.object({
    sectionTitle: z.string(),
    skills: z.array(z.object({
      category: z.string(),
      items: z.string(),
    })),
  })),
  experience: z.array(z.object({
    role: z.string(),
    company: z.string(),
    location: z.string().optional(),
    startDate: z.string(),
    endDate: z.string(),
    bullets: z.array(z.string()),
  })),
  education: z.array(z.object({
    degree: z.string(),
    institution: z.string(),
    year: z.string().optional(),
  })),
  additionalSections: z.array(z.object({
    title: z.string(),
    items: z.array(z.string()),
  })).optional(),
});
export type StructuredCv = z.infer<typeof StructuredCvSchema>;

export const CvVariantSchema = z.object({
  id: z.string(),
  clientId: z.string(),
  variantName: z.string(),
  targetRole: z.string(),
  cvContent: z.string(),
  structuredCv: z.string().nullable().optional(),
  atsScore: z.number().nullable().optional(),
  highlights: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CvVariant = z.infer<typeof CvVariantSchema>;

export const GenerateCvsRequestSchema = z.object({
  clientId: z.string(),
});

export const CvVariantAngleSchema = z.enum([
  "leadership",
  "ic_depth",
  "generalist",
  "target_role",
]);
export type CvVariantAngle = z.infer<typeof CvVariantAngleSchema>;

export const GenerateCvVariantRequestSchema = z.object({
  clientId: z.string(),
  angle: CvVariantAngleSchema,
});

// ============= JOB MATCH =============

export const JobStatusSchema = z.enum([
  "new",
  "shortlisted",
  "applied",
  "followed_up",
  "rejected",
  "interviewing",
  "offer",
]);
export type JobStatus = z.infer<typeof JobStatusSchema>;

export const DecisionMakerSchema = z.object({
  name: z.string(),
  title: z.string(),
  email: z.string().optional(),
  linkedin: z.string().optional(),
  confidence: z.number().optional(),
  phone: z.string().optional(),
  emailVerified: z.boolean().optional(),
  enrichedAt: z.string().optional(),
  category: z.enum(["hr_talent", "leadership", "job_recruiter"]).optional(),
  enrichmentLevel: z.enum(["quick", "deep"]).optional(),
});
export type DecisionMaker = z.infer<typeof DecisionMakerSchema>;

export const JobMatchSchema = z.object({
  id: z.string(),
  clientId: z.string(),
  jobTitle: z.string(),
  company: z.string(),
  location: z.string().nullable().optional(),
  jobUrl: z.string().nullable().optional(),
  jobDescription: z.string().nullable().optional(),
  salaryRange: z.string().nullable().optional(),
  postedAt: z.string().nullable().optional(),
  source: z.string().nullable().optional(),
  companyLogo: z.string().nullable().optional(),
  matchScore: z.number().nullable().optional(),
  matchReason: z.string().nullable().optional(),
  keywordScore: z.number().nullable().optional(),
  aiScore: z.number().nullable().optional(),
  status: z.string(),
  decisionMakers: z.string().nullable().optional(),
  emailSubject: z.string().nullable().optional(),
  emailBody: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type JobMatch = z.infer<typeof JobMatchSchema>;

export const FindJobsRequestSchema = z.object({
  clientId: z.string(),
  count: z.number().min(1).max(30).default(15),
});

export const CreateJobSchema = z.object({
  clientId: z.string(),
  jobTitle: z.string(),
  company: z.string(),
  location: z.string().optional(),
  jobUrl: z.string().optional(),
  jobDescription: z.string().optional(),
  salaryRange: z.string().optional(),
  source: z.string().optional(),
  companyLogo: z.string().optional(),
});

export const UpdateJobSchema = z.object({
  status: JobStatusSchema.optional(),
  matchScore: z.number().optional(),
  matchReason: z.string().optional(),
  decisionMakers: z.array(DecisionMakerSchema).optional(),
  emailSubject: z.string().optional(),
  emailBody: z.string().optional(),
});

// ============= OUTREACH =============

export const OutreachChannelSchema = z.enum([
  "email",
  "linkedin_connect",
  "linkedin_message",
  "whatsapp",
  "referral_ask",
]);
export type OutreachChannel = z.infer<typeof OutreachChannelSchema>;

export const OutreachStatusSchema = z.enum([
  "queued",
  "sent",
  "replied",
  "bounced",
  "scheduled",
]);
export type OutreachStatus = z.infer<typeof OutreachStatusSchema>;

export const OutreachSchema = z.object({
  id: z.string(),
  clientId: z.string(),
  jobMatchId: z.string().nullable().optional(),
  channel: z.string(),
  targetName: z.string(),
  targetTitle: z.string().nullable().optional(),
  targetCompany: z.string().nullable().optional(),
  targetEmail: z.string().nullable().optional(),
  targetLinkedin: z.string().nullable().optional(),
  subject: z.string().nullable().optional(),
  message: z.string(),
  status: z.string(),
  scheduledFor: z.string().nullable().optional(),
  sentAt: z.string().nullable().optional(),
  repliedAt: z.string().nullable().optional(),
  replyCategory: z.string().nullable().optional(),
  replySnippet: z.string().nullable().optional(),
  replyHandled: z.boolean().optional(),
  followUpOf: z.string().nullable().optional(),
  followUpNumber: z.number(),
  notes: z.string().nullable().optional(),
  attachmentName: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Outreach = z.infer<typeof OutreachSchema>;

export const CreateOutreachSchema = z.object({
  clientId: z.string(),
  jobMatchId: z.string().optional(),
  channel: OutreachChannelSchema,
  targetName: z.string(),
  targetTitle: z.string().optional(),
  targetCompany: z.string().optional(),
  targetEmail: z.string().optional(),
  targetLinkedin: z.string().optional(),
  subject: z.string().optional(),
  message: z.string(),
  attachmentName: z.string().optional(),
  attachmentData: z.string().optional(),
});

export const ReplyCategorySchema = z.enum([
  "interested",
  "not_now",
  "not_interested",
  "auto_reply",
  "unclear",
]);
export type ReplyCategory = z.infer<typeof ReplyCategorySchema>;

export const UpdateOutreachSchema = z.object({
  status: OutreachStatusSchema.optional(),
  sentAt: z.string().optional(),
  repliedAt: z.string().optional(),
  notes: z.string().optional(),
  message: z.string().optional(),
  subject: z.string().optional(),
  attachmentName: z.string().nullable().optional(),
  attachmentData: z.string().nullable().optional(),
  replyCategory: ReplyCategorySchema.optional(),
  replyHandled: z.boolean().optional(),
});

// Manual inbox reply scan (Phase 2).
export const ScanRepliesSchema = z.object({
  scope: z.enum(["all", "client"]).default("all"),
  clientId: z.string().optional(),
});

export const ReplyScanStatusSchema = z.object({
  scanId: z.string(),
  status: z.enum(["running", "done", "failed"]),
  accountsTotal: z.number(),
  accountsScanned: z.number(),
  repliesFound: z.number(),
  byCategory: z.record(z.string(), z.number()),
  current: z.string().nullable(),
  errors: z.array(z.string()),
  startedAt: z.string(),
  completedAt: z.string().nullable(),
});
export type ReplyScanStatus = z.infer<typeof ReplyScanStatusSchema>;

// Throttled "send all queued" batch. intervalSeconds is the base gap between
// each email; jitterSeconds adds a random 0..jitter extra to look human and
// avoid Gmail rate-flagging.
export const SendBatchSchema = z.object({
  scope: z.enum(["all", "client"]).default("all"),
  clientId: z.string().optional(),
  intervalSeconds: z.number().int().min(10).max(900).default(90),
  jitterSeconds: z.number().int().min(0).max(180).default(20),
});
export type SendBatch = z.infer<typeof SendBatchSchema>;

export const SendBatchStatusSchema = z.object({
  batchId: z.string(),
  scope: z.enum(["all", "client"]),
  clientId: z.string().nullable(),
  intervalSeconds: z.number(),
  jitterSeconds: z.number(),
  status: z.enum(["running", "done", "cancelled", "failed"]),
  total: z.number(),
  sent: z.number(),
  failed: z.number(),
  current: z.string().nullable(),
  nextSendAt: z.string().nullable(),
  errors: z.array(z.string()),
  startedAt: z.string(),
  completedAt: z.string().nullable(),
});
export type SendBatchStatus = z.infer<typeof SendBatchStatusSchema>;

// ============= PHASE 6 — CAMPAIGN SCHEDULER =============
// A batch of already-queued outreach emails scheduled to auto-send at a future
// time. Fired by the in-process scheduler tick, reusing the throttled send path.
export const CampaignStatusSchema = z.enum(["pending", "running", "done", "cancelled", "failed"]);
export type CampaignStatus = z.infer<typeof CampaignStatusSchema>;

export const CreateScheduledCampaignSchema = z.object({
  name: z.string().min(1).max(120),
  scope: z.enum(["all", "client"]).default("all"),
  clientId: z.string().optional(),
  sendAt: z.string(), // ISO datetime
  intervalSeconds: z.number().int().min(10).max(900).default(90),
  jitterSeconds: z.number().int().min(0).max(180).default(20),
});
export type CreateScheduledCampaign = z.infer<typeof CreateScheduledCampaignSchema>;

export const ScheduledCampaignSchema = z.object({
  id: z.string(),
  name: z.string(),
  scope: z.string(),
  clientId: z.string().nullable().optional(),
  clientName: z.string().nullable().optional(),
  sendAt: z.string(),
  intervalSeconds: z.number(),
  jitterSeconds: z.number(),
  status: z.string(),
  total: z.number(),
  sent: z.number(),
  failed: z.number(),
  error: z.string().nullable().optional(),
  createdById: z.string().nullable().optional(),
  startedAt: z.string().nullable().optional(),
  completedAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ScheduledCampaign = z.infer<typeof ScheduledCampaignSchema>;

// ============= PHASE 4 — LINKEDIN OUTREACH TASKS =============

export const LinkedinTaskTypeSchema = z.enum(["connect", "message", "follow_up"]);
export type LinkedinTaskType = z.infer<typeof LinkedinTaskTypeSchema>;

export const LinkedinTaskStatusSchema = z.enum(["pending", "done", "skipped"]);
export type LinkedinTaskStatus = z.infer<typeof LinkedinTaskStatusSchema>;

export const LinkedinTaskSchema = z.object({
  id: z.string(),
  clientId: z.string(),
  jobMatchId: z.string().nullable().optional(),
  type: z.string(),
  targetName: z.string(),
  targetTitle: z.string().nullable().optional(),
  targetCompany: z.string().nullable().optional(),
  targetLinkedin: z.string().nullable().optional(),
  connectionNote: z.string().nullable().optional(),
  firstMessage: z.string().nullable().optional(),
  status: z.string(),
  dueDate: z.string(),
  doneAt: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type LinkedinTask = z.infer<typeof LinkedinTaskSchema>;

// Generate today's tasks for one client from job decision-makers who have a
// LinkedIn URL. No body beyond the path param, kept for future options.
export const GenerateLinkedinTasksSchema = z.object({
  clientId: z.string(),
});

// Manually add a single task.
export const CreateLinkedinTaskSchema = z.object({
  clientId: z.string(),
  jobMatchId: z.string().optional(),
  type: LinkedinTaskTypeSchema.default("connect"),
  targetName: z.string().min(1),
  targetTitle: z.string().optional(),
  targetCompany: z.string().optional(),
  targetLinkedin: z.string().optional(),
  connectionNote: z.string().optional(),
  firstMessage: z.string().optional(),
});

export const UpdateLinkedinTaskSchema = z.object({
  status: LinkedinTaskStatusSchema.optional(),
  connectionNote: z.string().nullable().optional(),
  firstMessage: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

// GET /today shape: per-client task list + daily-limit counters.
export const LinkedinTasksTodaySchema = z.object({
  clientId: z.string(),
  clientName: z.string(),
  clientRole: z.string().nullable(),
  limit: z.number(),
  doneToday: z.number(),
  pendingToday: z.number(),
  remaining: z.number(),
  tasks: z.array(LinkedinTaskSchema),
});
export type LinkedinTasksToday = z.infer<typeof LinkedinTasksTodaySchema>;

// ============= LINKEDIN AUDIT =============

export const ScrapedLinkedinExperienceSchema = z.object({
  title: z.string(),
  company: z.string(),
  duration: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
});

export const ScrapedLinkedinEducationSchema = z.object({
  school: z.string(),
  degree: z.string().nullable().optional(),
  field: z.string().nullable().optional(),
  duration: z.string().nullable().optional(),
});

export const ScrapedLinkedinProfileSchema = z.object({
  profileUrl: z.string(),
  fullName: z.string().nullable().optional(),
  headline: z.string().nullable().optional(),
  about: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  currentRole: z.string().nullable().optional(),
  currentCompany: z.string().nullable().optional(),
  experiences: z.array(ScrapedLinkedinExperienceSchema),
  education: z.array(ScrapedLinkedinEducationSchema),
  skills: z.array(z.string()),
  followerCount: z.number().nullable().optional(),
  connectionCount: z.number().nullable().optional(),
});
export type ScrapedLinkedinProfile = z.infer<typeof ScrapedLinkedinProfileSchema>;

export const LinkedinAuditSchema = z.object({
  id: z.string(),
  clientId: z.string(),
  profileUrl: z.string(),
  currentHeadline: z.string().nullable().optional(),
  currentAbout: z.string().nullable().optional(),
  scrapedProfile: z.string().nullable().optional(),
  scrapedAt: z.string().nullable().optional(),
  overallScore: z.number().nullable().optional(),
  newHeadline: z.string().nullable().optional(),
  newAbout: z.string().nullable().optional(),
  newExperience: z.string().nullable().optional(),
  keywordsAdded: z.string().nullable().optional(),
  improvements: z.string().nullable().optional(),
  status: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type LinkedinAudit = z.infer<typeof LinkedinAuditSchema>;

export const ScrapeLinkedinProfileSchema = z.object({
  clientId: z.string(),
  profileUrl: z.string().min(1),
});

export const CreateLinkedinAuditSchema = z.object({
  clientId: z.string(),
  profileUrl: z.string(),
  currentHeadline: z.string().optional(),
  currentAbout: z.string().optional(),
  useScrapedProfile: z.boolean().optional(),
});

// ============= LINKEDIN REPORT (client-shareable deliverable) =============

export const LinkedinReportSectionSchema = z.object({
  current: z.string(),
  whyHurting: z.string(),
  recommended: z.string(),
  whyWorks: z.string(),
});
export type LinkedinReportSection = z.infer<typeof LinkedinReportSectionSchema>;

export const LinkedinReportSectionsSchema = z.object({
  headline: LinkedinReportSectionSchema,
  about: LinkedinReportSectionSchema,
  experience: LinkedinReportSectionSchema,
});
export type LinkedinReportSections = z.infer<typeof LinkedinReportSectionsSchema>;

export const LinkedinReportSchema = z.object({
  id: z.string(),
  linkedinAuditId: z.string(),
  clientId: z.string(),
  shareToken: z.string(),
  executiveSummary: z.string(),
  sectionReasoning: z.string(),
  keywordStrategy: z.string(),
  viewCount: z.number(),
  lastViewedAt: z.string().nullable().optional(),
  publishedAt: z.string(),
  updatedAt: z.string(),
});
export type LinkedinReport = z.infer<typeof LinkedinReportSchema>;

// Public share payload — what the client sees (no internal IDs)
export const SharedLinkedinReportSchema = z.object({
  clientName: z.string(),
  clientCurrentRole: z.string().nullable().optional(),
  targetRoles: z.array(z.string()),
  profileUrl: z.string(),
  overallScore: z.number().nullable(),
  executiveSummary: z.string(),
  sections: LinkedinReportSectionsSchema,
  keywordStrategy: z.string(),
  keywordsAdded: z.array(z.string()),
  csmName: z.string().nullable().optional(),
  csmEmail: z.string().nullable().optional(),
  publishedAt: z.string(),
});
export type SharedLinkedinReport = z.infer<typeof SharedLinkedinReportSchema>;

export const PublishLinkedinReportSchema = z.object({
  auditId: z.string(),
});

// ============= ACTIVITY =============

export const ActivitySchema = z.object({
  id: z.string(),
  clientId: z.string().nullable().optional(),
  csmId: z.string().nullable().optional(),
  type: z.string(),
  title: z.string(),
  description: z.string().nullable().optional(),
  metadata: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type Activity = z.infer<typeof ActivitySchema>;

// ============= DAILY REPORT =============

export const DailyReportSchema = z.object({
  id: z.string(),
  clientId: z.string(),
  date: z.string(),
  outreachCount: z.number(),
  jobsAddedCount: z.number(),
  repliesCount: z.number(),
  followUpsCount: z.number(),
  summary: z.string().nullable().optional(),
  highlights: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type DailyReport = z.infer<typeof DailyReportSchema>;

// ============= WEEKLY REPORT =============

export const WeeklyReportSchema = z.object({
  id: z.string(),
  clientId: z.string(),
  weekStart: z.string(),
  weekEnd: z.string(),
  outreachSent: z.number(),
  replies: z.number(),
  jobsAdded: z.number(),
  followUps: z.number(),
  interviews: z.number(),
  linkedinDone: z.number(),
  summary: z.string(),
  highlights: z.string().nullable().optional(),
  nextWeek: z.string().nullable().optional(),
  shareToken: z.string(),
  viewCount: z.number(),
  lastViewedAt: z.string().nullable().optional(),
  generatedBy: z.string().nullable().optional(),
  publishedAt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type WeeklyReport = z.infer<typeof WeeklyReportSchema>;

// weekStart optional — defaults to the last completed week (Mon-Sun).
export const GenerateWeeklyReportSchema = z.object({
  clientId: z.string(),
  weekStart: z.string().optional(),
});

// Public, client-facing shape (no auth). highlights/nextWeek parsed to arrays.
export const SharedWeeklyReportSchema = z.object({
  clientName: z.string(),
  clientCurrentRole: z.string().nullable(),
  weekStart: z.string(),
  weekEnd: z.string(),
  outreachSent: z.number(),
  replies: z.number(),
  jobsAdded: z.number(),
  followUps: z.number(),
  interviews: z.number(),
  linkedinDone: z.number(),
  summary: z.string(),
  highlights: z.array(z.string()),
  nextWeek: z.array(z.string()),
  csmName: z.string().nullable(),
  csmEmail: z.string().nullable(),
  publishedAt: z.string(),
});
export type SharedWeeklyReport = z.infer<typeof SharedWeeklyReportSchema>;

// ============= CV PARSE =============

export const ParseCvRequestSchema = z.object({
  cvText: z.string().min(20),
  clientId: z.string().optional(),
});

export const ParsedCvSchema = z.object({
  fullName: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  location: z.string().optional(),
  currentRole: z.string().optional(),
  currentCompany: z.string().optional(),
  yearsExperience: z.number().optional(),
  summary: z.string().optional(),
  skills: z.array(z.string()).default([]),
  experience: z
    .array(
      z.object({
        company: z.string(),
        role: z.string(),
        duration: z.string().optional(),
        bullets: z.array(z.string()).default([]),
      })
    )
    .default([]),
  education: z
    .array(
      z.object({
        institution: z.string(),
        degree: z.string().optional(),
        year: z.string().optional(),
      })
    )
    .default([]),
});
export type ParsedCv = z.infer<typeof ParsedCvSchema>;

// ============= PREMIUM TIER — MULTI-TOUCH CADENCES =============

export const CadenceChannelSchema = z.enum([
  "email",
  "linkedin_connect",
  "linkedin_message",
]);
export type CadenceChannel = z.infer<typeof CadenceChannelSchema>;

export const CadenceAudienceSchema = z.enum([
  "executive",
  "hiring_manager",
  "founder_director",
]);
export type CadenceAudience = z.infer<typeof CadenceAudienceSchema>;

export const CadenceStepSchema = z.object({
  stepNumber: z.number().min(1),
  dayOffset: z.number().min(0).max(120),
  channel: CadenceChannelSchema,
  subjectTemplate: z.string().optional(),
  bodyTemplate: z.string(),
  hint: z.string().optional(),
});
export type CadenceStep = z.infer<typeof CadenceStepSchema>;

export const CadenceSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable().optional(),
  audience: CadenceAudienceSchema,
  totalDays: z.number(),
  steps: z.array(CadenceStepSchema),
  version: z.number(),
  isBuiltIn: z.boolean(),
  clientId: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Cadence = z.infer<typeof CadenceSchema>;

export const CadenceTouchStatusSchema = z.enum([
  "pending",
  "sent",
  "skipped",
  "replied",
]);
export type CadenceTouchStatus = z.infer<typeof CadenceTouchStatusSchema>;

export const CadenceTouchSchema = z.object({
  id: z.string(),
  enrollmentId: z.string(),
  stepNumber: z.number(),
  channel: CadenceChannelSchema,
  subjectTemplate: z.string().nullable().optional(),
  bodyTemplate: z.string(),
  scheduledFor: z.string(),
  status: CadenceTouchStatusSchema,
  sentAt: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  outreachId: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CadenceTouch = z.infer<typeof CadenceTouchSchema>;

export const CadenceEnrollmentStatusSchema = z.enum([
  "active",
  "paused",
  "completed",
  "abandoned",
]);
export type CadenceEnrollmentStatus = z.infer<typeof CadenceEnrollmentStatusSchema>;

export const CadenceEnrollmentSchema = z.object({
  id: z.string(),
  cadenceId: z.string(),
  campaignCompanyId: z.string().nullable().optional(),
  clientId: z.string(),
  startedAt: z.string(),
  status: CadenceEnrollmentStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CadenceEnrollment = z.infer<typeof CadenceEnrollmentSchema>;

export const CadenceEnrollmentDetailSchema = CadenceEnrollmentSchema.extend({
  cadence: CadenceSchema,
  touches: z.array(CadenceTouchSchema),
});
export type CadenceEnrollmentDetail = z.infer<typeof CadenceEnrollmentDetailSchema>;

export const EnrollCadenceSchema = z.object({
  cadenceId: z.string().min(1),
  clientId: z.string().min(1),
  startDate: z.string().optional(), // ISO; defaults to now
});

export const UpdateCadenceEnrollmentSchema = z.object({
  status: CadenceEnrollmentStatusSchema.optional(),
});

export const UpdateCadenceTouchSchema = z.object({
  status: CadenceTouchStatusSchema.optional(),
  notes: z.string().optional(),
  scheduledFor: z.string().optional(),
});

// ============= CLIENT GMAIL =============

export const ClientGmailSchema = z.object({
  id: z.string(),
  clientId: z.string(),
  email: z.string(),
  appPassword: z.string(),
  label: z.string().nullable().optional(),
  isDefault: z.boolean(),
  verifiedAt: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type ClientGmail = z.infer<typeof ClientGmailSchema>;

export const CreateClientGmailSchema = z.object({
  clientId: z.string().min(1),
  email: z.string().email(),
  appPassword: z.string().min(1),
  label: z.string().optional(),
});

export const UpdateClientGmailSchema = z.object({
  label: z.string().optional(),
  isDefault: z.boolean().optional(),
});

// ============= ONBOARDING =============

export const OnboardingSchema = z.object({
  fullName: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional(),
  whatsapp: z.string().optional(),
  location: z.string().optional(),
  linkedinUrl: z.string().optional(),
  currentRole: z.string().optional(),
  currentCompany: z.string().optional(),
  yearsExperience: z.number().optional(),
  originalCvText: z.string().optional(),
  employmentStatus: z.string().optional(),
  currentCtc: z.number().optional(),
  targetRoles: z.array(z.string()).optional(),
  targetLocations: z.array(z.string()).optional(),
  targetIndustries: z.array(z.string()).optional(),
  targetCompanies: z.array(z.string()).optional(),
  blockedCompanies: z.array(z.string()).optional(),
  skills: z.array(z.string()).optional(),
  workMode: z.string().optional(),
  employmentType: z.array(z.string()).optional(),
  seniority: z.string().optional(),
  minSalaryLpa: z.number().optional(),
  maxSalaryLpa: z.number().optional(),
  noticePeriod: z.string().optional(),
  packageType: z.string().optional(),
  originalCvFilename: z.string().optional(),
});

// ============= JOB SEARCH STUDIO =============

const StudioPlatform = z.enum(["naukri", "indeed", "linkedin", "glassdoor", "wellfound", "remoteok", "internshala", "jsearch"]);

export const RawJobSearchSchema = z.object({
  clientId: z.string(),
  platform: StudioPlatform.optional(),
  platforms: z.array(StudioPlatform).min(1).max(8).optional(),
  keyword: z.string().min(1).max(100),
  location: z.string().max(100).optional(),
  maxItems: z.number().int().min(5).max(100).default(50),
  exactPhrase: z.boolean().optional().default(false),
  minYears: z.number().int().min(0).max(30).optional(),
  maxYears: z.number().int().min(0).max(30).optional(),
  workMode: z.enum(["remote", "hybrid", "onsite", "any"]).optional(),
  excludeCompanies: z.array(z.string().trim().min(1)).optional(),
  excludeTitleKeywords: z.array(z.string().trim().min(1)).optional(),
  scoreResults: z.boolean().optional().default(false),
});
export type RawJobSearch = z.infer<typeof RawJobSearchSchema>;

export const RawJobSaveSchema = z.object({
  clientId: z.string(),
  jobs: z.array(z.object({
    jobTitle: z.string(),
    company: z.string(),
    location: z.string().optional(),
    jobUrl: z.string().optional(),
    jobDescription: z.string().optional(),
    salaryRange: z.string().optional(),
    source: z.string(),
  })).min(1).max(100),
  enrichDMs: z.boolean().optional().default(false),
});
export type RawJobSave = z.infer<typeof RawJobSaveSchema>;

// ============= TEAM METRICS (Phase 7) =============

export const TeamMetricsRangeSchema = z.enum(["today", "7d", "30d"]);
export type TeamMetricsRange = z.infer<typeof TeamMetricsRangeSchema>;

// actions/totals kept as open records (string -> number) so new Activity types
// flow through without a schema change. Known keys are documented in the route.
export const EmployeeMetricsSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.string(),
  assignedClients: z.number(),
  actions: z.record(z.string(), z.number()),
});
export type EmployeeMetrics = z.infer<typeof EmployeeMetricsSchema>;

export const TeamMetricsSchema = z.object({
  range: TeamMetricsRangeSchema,
  from: z.string(),
  to: z.string(),
  employees: z.array(EmployeeMetricsSchema),
  totals: z.record(z.string(), z.number()),
});
export type TeamMetrics = z.infer<typeof TeamMetricsSchema>;

// ============= SOP CHECKLIST (Phase 7) =============

export const SopItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  order: z.number(),
  active: z.boolean(),
  isBuiltIn: z.boolean(),
  version: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SopItem = z.infer<typeof SopItemSchema>;

export const SopCheckStatusSchema = z.enum(["pending", "done", "skipped"]);
export type SopCheckStatus = z.infer<typeof SopCheckStatusSchema>;

export const SopTodayItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  order: z.number(),
  status: SopCheckStatusSchema,
  doneAt: z.string().nullable(),
});
export type SopTodayItem = z.infer<typeof SopTodayItemSchema>;

export const SopTodaySchema = z.object({
  day: z.string(),
  userId: z.string(),
  total: z.number(),
  doneCount: z.number(),
  pct: z.number(),
  items: z.array(SopTodayItemSchema),
});
export type SopToday = z.infer<typeof SopTodaySchema>;

export const CreateSopItemSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  order: z.number().optional(),
});
export type CreateSopItem = z.infer<typeof CreateSopItemSchema>;

export const UpdateSopItemSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  order: z.number().optional(),
  active: z.boolean().optional(),
});
export type UpdateSopItem = z.infer<typeof UpdateSopItemSchema>;

export const SopCheckActionSchema = z.object({
  sopItemId: z.string(),
  status: SopCheckStatusSchema,
});
export type SopCheckAction = z.infer<typeof SopCheckActionSchema>;
