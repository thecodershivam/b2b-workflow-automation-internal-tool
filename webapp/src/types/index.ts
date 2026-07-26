// Shared types mirroring backend/src/types.ts schemas
// Re-defined here for frontend type safety without backend import.

export interface User {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  role: string;
}

export interface Client {
  id: string;
  publicSlug: string;
  fullName: string;
  email: string;
  phone?: string | null;
  whatsapp?: string | null;
  currentRole?: string | null;
  currentCompany?: string | null;
  yearsExperience?: number | null;
  location?: string | null;
  linkedinUrl?: string | null;
  gmailEmail?: string | null;
  employmentStatus?: string | null;
  currentCtc?: number | null;
  status: string;
  packageType?: string | null;
  tier?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  originalCvText?: string | null;
  originalCvUrl?: string | null;
  parsedCv?: string | null;
  targetRoles?: string | null;
  targetIndustries?: string | null;
  targetLocations?: string | null;
  targetCompanies?: string | null;
  blockedCompanies?: string | null;
  skills?: string | null;
  employmentType?: string | null;
  seniority?: string | null;
  minSalaryLpa?: number | null;
  maxSalaryLpa?: number | null;
  workMode?: string | null;
  noticePeriod?: string | null;
  notes?: string | null;
  assignedCsmId?: string | null;
  assignedCsm?: { id: string; name: string; email: string; image?: string | null } | null;
  createdAt: string;
  updatedAt: string;
}

export interface StructuredCv {
  fullName: string;
  title: string;
  contact: {
    phone?: string;
    email?: string;
    linkedin?: string;
    location?: string;
  };
  summary: string;
  skillSections: Array<{
    sectionTitle: string;
    skills: Array<{ category: string; items: string }>;
  }>;
  experience: Array<{
    role: string;
    company: string;
    location?: string;
    startDate: string;
    endDate: string;
    bullets: string[];
  }>;
  education: Array<{
    degree: string;
    institution: string;
    year?: string;
  }>;
  additionalSections?: Array<{
    title: string;
    items: string[];
  }>;
}

export interface CvVariant {
  id: string;
  clientId: string;
  variantName: string;
  targetRole: string;
  cvContent: string;
  structuredCv?: string | null;
  atsScore?: number | null;
  highlights?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DecisionMaker {
  name: string;
  title: string;
  email?: string;
  linkedin?: string;
  confidence?: number;
  phone?: string;
  emailVerified?: boolean;
  enrichedAt?: string;
  category?: "hr_talent" | "leadership" | "job_recruiter";
  enrichmentLevel?: "quick" | "deep";
  enrichmentMethod?: "linkedin" | "email_finder" | "pattern_verified" | "none";
  mxProvider?: string;
}

export interface JobMatch {
  id: string;
  clientId: string;
  jobTitle: string;
  company: string;
  location?: string | null;
  jobUrl?: string | null;
  jobDescription?: string | null;
  salaryRange?: string | null;
  postedAt?: string | null;
  source?: string | null;
  companyLogo?: string | null;
  matchScore?: number | null;
  matchReason?: string | null;
  status: string;
  decisionMakers?: string | null;
  emailSubject?: string | null;
  emailBody?: string | null;
  scheduledDate?: string | null;
  outreachQueuedCount?: number;
  outreachSentCount?: number;
  outreachTotalCount?: number;
  createdAt: string;
  updatedAt: string;
  client?: { id: string; fullName: string };
  outreachCount?: number;
}

export interface Outreach {
  id: string;
  clientId: string;
  jobMatchId?: string | null;
  channel: string;
  targetName: string;
  targetTitle?: string | null;
  targetCompany?: string | null;
  targetEmail?: string | null;
  targetLinkedin?: string | null;
  subject?: string | null;
  message: string;
  status: string;
  scheduledFor?: string | null;
  sentAt?: string | null;
  repliedAt?: string | null;
  followUpOf?: string | null;
  followUpNumber: number;
  notes?: string | null;
  attachmentName?: string | null;
  createdAt: string;
  updatedAt: string;
  replyCategory?: ReplyCategory | null;
  replySnippet?: string | null;
  replyHandled?: boolean;
  client?: { id: string; fullName: string; assignedCsmId?: string | null };
  jobMatch?: { id: string; jobTitle: string; company: string } | null;
}

export type ReplyCategory =
  | "interested"
  | "not_now"
  | "not_interested"
  | "auto_reply"
  | "unclear";

export interface ReplyScanStatus {
  scanId: string;
  status: "running" | "done" | "failed";
  accountsTotal: number;
  accountsScanned: number;
  repliesFound: number;
  byCategory: Record<string, number>;
  current: string | null;
  errors: string[];
  startedAt: string;
  completedAt: string | null;
}

export interface ScrapedLinkedinExperience {
  title: string;
  company: string;
  duration?: string | null;
  location?: string | null;
  description?: string | null;
}

export interface ScrapedLinkedinEducation {
  school: string;
  degree?: string | null;
  field?: string | null;
  duration?: string | null;
}

export interface ScrapedLinkedinProfile {
  profileUrl: string;
  fullName?: string | null;
  headline?: string | null;
  about?: string | null;
  location?: string | null;
  currentRole?: string | null;
  currentCompany?: string | null;
  experiences: ScrapedLinkedinExperience[];
  education: ScrapedLinkedinEducation[];
  skills: string[];
  followerCount?: number | null;
  connectionCount?: number | null;
}

export interface LinkedinReportSection {
  current: string;
  whyHurting: string;
  recommended: string;
  whyWorks: string;
}

export interface LinkedinReport {
  id: string;
  linkedinAuditId: string;
  clientId: string;
  shareToken: string;
  executiveSummary: string;
  sectionReasoning: string;
  keywordStrategy: string;
  viewCount: number;
  lastViewedAt?: string | null;
  publishedAt: string;
  updatedAt: string;
}

export interface SharedLinkedinReport {
  clientName: string;
  clientCurrentRole?: string | null;
  targetRoles: string[];
  profileUrl: string;
  overallScore: number | null;
  executiveSummary: string;
  sections: {
    headline: LinkedinReportSection;
    about: LinkedinReportSection;
    experience: LinkedinReportSection;
  };
  keywordStrategy: string;
  keywordsAdded: string[];
  csmName?: string | null;
  csmEmail?: string | null;
  publishedAt: string;
}

export interface LinkedinAudit {
  id: string;
  clientId: string;
  profileUrl: string;
  currentHeadline?: string | null;
  currentAbout?: string | null;
  scrapedProfile?: string | null;
  scrapedAt?: string | null;
  overallScore?: number | null;
  newHeadline?: string | null;
  newAbout?: string | null;
  newExperience?: string | null;
  keywordsAdded?: string | null;
  improvements?: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface Activity {
  id: string;
  clientId?: string | null;
  csmId?: string | null;
  type: string;
  title: string;
  description?: string | null;
  metadata?: string | null;
  createdAt: string;
  csm?: { id: string; name: string; image?: string | null } | null;
}

export interface DailyReport {
  id: string;
  clientId: string;
  date: string;
  outreachCount: number;
  jobsAddedCount: number;
  repliesCount: number;
  followUpsCount: number;
  summary?: string | null;
  highlights?: string | null;
  createdAt: string;
}

export interface ParsedCv {
  fullName?: string;
  email?: string;
  phone?: string;
  location?: string;
  currentRole?: string;
  currentCompany?: string;
  yearsExperience?: number;
  summary?: string;
  skills: string[];
  experience: { company: string; role: string; duration?: string; bullets: string[] }[];
  education: { institution: string; degree?: string; year?: string }[];
}

export type CadenceChannel = "email" | "linkedin_connect" | "linkedin_message";

export type CadenceAudience = "executive" | "hiring_manager" | "founder_director";

export type CadenceTouchStatus = "pending" | "sent" | "skipped" | "replied";

export type CadenceEnrollmentStatus = "active" | "paused" | "completed" | "abandoned";

export interface CadenceStep {
  stepNumber: number;
  dayOffset: number;
  channel: CadenceChannel;
  subjectTemplate?: string;
  bodyTemplate: string;
  hint?: string;
}

export interface Cadence {
  id: string;
  name: string;
  description?: string | null;
  audience: CadenceAudience;
  totalDays: number;
  steps: CadenceStep[];
  version: number;
  isBuiltIn: boolean;
  clientId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CadenceTouch {
  id: string;
  enrollmentId: string;
  stepNumber: number;
  channel: CadenceChannel;
  subjectTemplate?: string | null;
  bodyTemplate: string;
  scheduledFor: string;
  status: CadenceTouchStatus;
  sentAt?: string | null;
  notes?: string | null;
  outreachId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CadenceEnrollment {
  id: string;
  cadenceId: string;
  campaignCompanyId: string;
  clientId: string;
  startedAt: string;
  status: CadenceEnrollmentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CadenceEnrollmentDetail extends CadenceEnrollment {
  cadence: Cadence;
  touches: CadenceTouch[];
}

export interface CadenceEnrollmentSummary extends CadenceEnrollment {
  cadence: { id: string; name: string; audience: CadenceAudience };
  campaignCompany: {
    id: string;
    companyName: string;
    companyLogoUrl?: string | null;
    dmName?: string | null;
    dmTitle?: string | null;
    campaignId: string;
  };
  touches: CadenceTouch[];
}

// Email template — see backend/src/lib/templates.ts
export type EmailTemplateKind = "followup1" | "followup2" | "dm_variant" | "initial";
export type DmCategory = "recruiter" | "hiring_manager" | "director_plus" | "generic";
export type SeniorityBand = "early" | "mid" | "senior" | "any";

export interface EmailTemplate {
  id: string;
  kind: EmailTemplateKind;
  dmCategory: DmCategory;
  seniorityBand: string;
  name: string;
  subjectTemplate: string;
  bodyTemplate: string;
  clientId?: string | null;
  isBuiltIn: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

// ============= DAILY OPS =============

export interface DailyOpsClientStats {
  clientId: string;
  clientName: string;
  clientRole: string | null;
  clientAvatar: string | null;
  outreachQueuedToday: number;
  outreachSentToday: number;
  jobsScannedToday: number;
  target: number;
  lastRunStatus: "scanning" | "enriching" | "queueing" | "done" | "failed" | null;
}

export interface DailyOpsRun {
  runId: string;
  clientId: string;
  status: "scanning" | "enriching" | "queueing" | "done" | "failed";
  step: string;
  progress: { current: number; total: number };
  jobsProcessed: number;
  emailsFound: number;
  outreachQueued: number;
  target: number;
  error?: string;
  startedAt: string;
  completedAt?: string;
}

// ============= SEND BATCH =============

export interface SendBatchStatus {
  batchId: string;
  scope: "all" | "client";
  clientId: string | null;
  intervalSeconds: number;
  jitterSeconds: number;
  status: "running" | "done" | "cancelled" | "failed";
  total: number;
  sent: number;
  failed: number;
  current: string | null;
  nextSendAt: string | null;
  errors: string[];
  startedAt: string;
  completedAt: string | null;
}

// ============= PHASE 6 — CAMPAIGN SCHEDULER =============

export type CampaignStatus =
  | "pending"
  | "running"
  | "done"
  | "cancelled"
  | "failed";

export interface ScheduledCampaign {
  id: string;
  name: string;
  scope: "all" | "client";
  clientId?: string | null;
  clientName?: string | null;
  sendAt: string;
  intervalSeconds: number;
  jitterSeconds: number;
  status: CampaignStatus;
  total: number;
  sent: number;
  failed: number;
  error?: string | null;
  createdById?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignPreview {
  queuedCount: number;
}

// ============= PHASE 4 — LINKEDIN OUTREACH TASKS =============

export type LinkedinTaskStatus = "pending" | "done" | "skipped";

export interface LinkedinTask {
  id: string;
  clientId: string;
  jobMatchId?: string | null;
  type: string; // connect | message | follow_up
  targetName: string;
  targetTitle?: string | null;
  targetCompany?: string | null;
  targetLinkedin?: string | null;
  connectionNote?: string | null;
  firstMessage?: string | null;
  status: LinkedinTaskStatus;
  dueDate: string;
  doneAt?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LinkedinTasksToday {
  clientId: string;
  clientName: string;
  clientRole: string | null;
  limit: number;
  doneToday: number;
  pendingToday: number;
  remaining: number;
  tasks: LinkedinTask[];
}

// ============= PHASE 5 — WEEKLY REPORTS =============

export interface WeeklyReport {
  id: string;
  clientId: string;
  weekStart: string;
  weekEnd: string;
  outreachSent: number;
  replies: number;
  jobsAdded: number;
  followUps: number;
  interviews: number;
  linkedinDone: number;
  summary: string;
  highlights?: string | null; // JSON string[]
  nextWeek?: string | null; // JSON string[]
  shareToken: string;
  viewCount: number;
  lastViewedAt?: string | null;
  generatedBy?: string | null;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SharedWeeklyReport {
  clientName: string;
  clientCurrentRole: string | null;
  weekStart: string;
  weekEnd: string;
  outreachSent: number;
  replies: number;
  jobsAdded: number;
  followUps: number;
  interviews: number;
  linkedinDone: number;
  summary: string;
  highlights: string[];
  nextWeek: string[];
  csmName: string | null;
  csmEmail: string | null;
  publishedAt: string;
}

// ============= PHASE 7 — TEAM METRICS =============

export type TeamMetricsRange = "today" | "7d" | "30d";

export interface EmployeeMetrics {
  id: string;
  name: string;
  email: string;
  role: string;
  assignedClients: number;
  actions: Record<string, number>;
}

export interface TeamMetrics {
  range: TeamMetricsRange;
  from: string;
  to: string;
  employees: EmployeeMetrics[];
  totals: Record<string, number>;
}

// ============= PHASE 7 — DAILY SOP =============

export type SopStatus = "pending" | "done" | "skipped";

export interface SopItem {
  id: string;
  title: string;
  description: string | null;
  order: number;
  active: boolean;
  isBuiltIn: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface SopTodayItem {
  id: string;
  title: string;
  description: string | null;
  order: number;
  status: SopStatus;
  doneAt: string | null;
}

export interface SopToday {
  day: string;
  userId: string;
  total: number;
  doneCount: number;
  pct: number;
  items: SopTodayItem[];
}
