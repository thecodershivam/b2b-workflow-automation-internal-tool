import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useJobs, useUpdateJob, useDeleteJob, useRegenerateEmail, useBackfillDms, useGenerateEmailForDm } from "@/hooks/useJobs";
import { useCreateOutreach } from "@/hooks/useOutreach";
import { useEnrichDm } from "@/hooks/useEnrich";
import { useApplyDmTemplate } from "@/hooks/useTemplates";
import { useScanHistory } from "@/hooks/useJobScan";
import { DmCommandCenter } from "./DmCommandCenter";
import { JobScanModal } from "./JobScanModal";
import { TemplatePicker } from "./TemplatePicker";
import type { Client, JobMatch, DecisionMaker } from "@/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Sparkles,
  MapPin,
  Building2,
  Mail,
  Linkedin,
  Send,
  Trash2,
  RefreshCw,
  Briefcase,
  Eye,
  Zap,
  Phone,
  Users,
  Wand2,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  LayoutList,
  Table2,
  Clock,
} from "lucide-react";

function timeAgo(date: string | Date): string {
  const now = new Date();
  const then = new Date(date);
  const seconds = Math.floor((now.getTime() - then.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 4) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

const jobStatuses = [
  "new",
  "shortlisted",
  "applied",
  "followed_up",
  "rejected",
  "interviewing",
  "offer",
];

export function JobsPanel({ client }: { client: Client }) {
  const { data: jobs, isPending } = useJobs({ clientId: client.id });
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const { data: scanHistory } = useScanHistory(client.id);
  const lastScan = scanHistory?.[0];
  const previewJob = jobs?.find((j) => j.id === previewId);
  const [view, setView] = useState<"jobs" | "dms">("jobs");
  const backfillDms = useBackfillDms();
  const jobsMissingDms = (jobs ?? []).filter((j) => {
    try {
      const dms = JSON.parse(j.decisionMakers ?? "[]") as DecisionMaker[];
      return dms.length === 0;
    } catch {
      return true;
    }
  }).length;

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-2xl">Job matching engine</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-md">
              Scrapes LinkedIn, Indeed & Naukri in real-time · AI scores against CV · enriches hiring contacts via Serper.
            </p>
            {lastScan ? (
              <div className="flex items-center gap-2 mt-2 text-[11px] text-muted-foreground">
                <span className={lastScan.status === "running" ? "text-primary font-medium" : ""}>
                  {lastScan.status === "running"
                    ? "Scan running…"
                    : lastScan.status === "done"
                    ? `Last scan: ${lastScan.savedCount} jobs added`
                    : "Last scan failed"}
                </span>
                <span>·</span>
                <span>{new Date(lastScan.startedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                <span>·</span>
                {(lastScan.platforms ?? []).map((p) => (
                  <Badge key={p} variant="outline" className="text-[9px] capitalize py-0">{p}</Badge>
                ))}
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2 items-center shrink-0">
            {(jobs?.length ?? 0) > 0 ? (
              <div className="flex rounded-md border border-border overflow-hidden mr-1">
                <Button
                  variant={view === "jobs" ? "default" : "ghost"}
                  size="sm"
                  className="h-8 rounded-none text-xs px-3"
                  onClick={() => setView("jobs")}
                >
                  <LayoutList className="h-3.5 w-3.5 mr-1" />
                  Jobs
                </Button>
                <Button
                  variant={view === "dms" ? "default" : "ghost"}
                  size="sm"
                  className="h-8 rounded-none text-xs px-3"
                  onClick={() => setView("dms")}
                >
                  <Table2 className="h-3.5 w-3.5 mr-1" />
                  DMs
                </Button>
              </div>
            ) : null}
            {(jobs?.length ?? 0) > 0 ? (
              <Button
                variant="outline"
                disabled={backfillDms.isPending}
                onClick={() =>
                  backfillDms.mutate(client.id, {
                    onSuccess: (data) =>
                      data.total === 0
                        ? toast.info("All jobs already have decision makers")
                        : toast.success(`Found decision makers for ${data.enriched}/${data.total} jobs`),
                    onError: (err: Error) =>
                      toast.error(err.message || "Backfill failed"),
                  })
                }
              >
                {backfillDms.isPending ? (
                  <RefreshCw className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Users className="h-4 w-4 mr-1.5" />
                )}
                Find DMs{jobsMissingDms > 0 ? ` (${jobsMissingDms})` : ""}
              </Button>
            ) : null}
            <Button onClick={() => setScanOpen(true)}>
              <Zap className="h-4 w-4 mr-1.5" />
              Scan jobs
            </Button>
          </div>
        </div>
      </Card>

      {isPending ? (
        <p className="text-sm text-muted-foreground">Loading jobs…</p>
      ) : (jobs?.length ?? 0) === 0 ? (
        <Card className="p-10 text-center">
          <Briefcase className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
          <div className="font-display text-2xl mb-1">No matched jobs yet</div>
          <p className="text-sm text-muted-foreground mb-5">
            Run the matching engine to populate the pipeline with hand-picked roles.
          </p>
        </Card>
      ) : view === "jobs" ? (
        <div className="space-y-2">
          {jobs!.map((job) => (
            <JobRow key={job.id} job={job} client={client} onPreview={() => setPreviewId(job.id)} />
          ))}
        </div>
      ) : (
        <DmCommandCenter jobs={jobs!} client={client} />
      )}

      <Dialog open={!!previewJob} onOpenChange={(o) => !o && setPreviewId(null)}>
        <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
          {previewJob ? <JobDetail job={previewJob} client={client} /> : null}
        </DialogContent>
      </Dialog>

      <JobScanModal
        client={client}
        open={scanOpen}
        onOpenChange={setScanOpen}
        onScanComplete={() => {
          // jobs query auto-invalidated by the hook
        }}
      />
    </div>
  );
}

const LOGO_TOKEN = "pk_dL7NgnT3Rp6ltCAYZZzs_g";
function companyLogoUrl(job: JobMatch): string {
  if (job.companyLogo) return job.companyLogo;
  const domain = job.company.toLowerCase().replace(/[^a-z0-9]/g, "") + ".com";
  return `https://img.logo.dev/${domain}?token=${LOGO_TOKEN}&size=80&format=png`;
}

function JobRow({ job, client, onPreview }: { job: JobMatch; client: Client; onPreview: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const update = useUpdateJob();
  const del = useDeleteJob();
  const enrichDm = useEnrichDm();
  const generateEmail = useGenerateEmailForDm();
  const applyTemplate = useApplyDmTemplate();
  const createOutreach = useCreateOutreach();

  const dms = (() => {
    try {
      return JSON.parse(job.decisionMakers ?? "[]") as DecisionMaker[];
    } catch {
      return [];
    }
  })();

  const dmsWithEmail = dms.filter(d => !!d.email).length;

  const categorizeDm = (dm: DecisionMaker) => {
    if (dm.category) return dm.category;
    if (/recruiter|hr|talent|people|hiring/i.test(dm.title)) return "hr_talent";
    if (/founder|director|vp|ceo|cto|head|chief/i.test(dm.title)) return "leadership";
    return "hr_talent";
  };

  const queueOutreach = async (dm: DecisionMaker, channel: "email" | "linkedin_connect" | "referral_ask") => {
    let subject = job.emailSubject ?? "";
    let message = job.emailBody ?? "";
    if (channel === "linkedin_connect") {
      subject = "";
      message = `Hi ${dm.name.split(" ")[0]}, I came across your work at ${job.company} and was hoping to connect. I'm exploring roles in ${client.targetRoles ? JSON.parse(client.targetRoles)[0] : "your space"} and would love to learn more about the team.`;
    } else if (channel === "referral_ask") {
      subject = "";
      message = `Hi ${dm.name.split(" ")[0]}, I noticed you're at ${job.company}. I just applied for the ${job.jobTitle} role and would be incredibly grateful if you could share any insight on the team or pass along my profile internally. Happy to send across my CV.`;
    }
    await createOutreach.mutateAsync({
      clientId: client.id,
      jobMatchId: job.id,
      channel,
      targetName: dm.name,
      targetTitle: dm.title,
      targetCompany: job.company,
      targetEmail: dm.email,
      targetLinkedin: dm.linkedin,
      subject,
      message,
    });
    toast.success(`Queued ${channel.replace("_", " ")} to ${dm.name}`);
  };

  return (
    <Card className="p-4 hover:border-primary/30 transition-colors">
      {/* Main row */}
      <div className="flex items-start gap-3">
        {/* Company logo */}
        <div className="h-10 w-10 rounded-lg border border-border bg-secondary/30 flex items-center justify-center shrink-0 overflow-hidden">
          <img
            src={companyLogoUrl(job)}
            alt={job.company}
            className="h-10 w-10 rounded-lg object-contain"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
              (e.target as HTMLImageElement).parentElement!.querySelector(".logo-fallback")?.classList.remove("hidden");
            }}
          />
          <Building2 className="h-5 w-5 text-muted-foreground hidden logo-fallback" />
        </div>

        {/* Job info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-medium text-base leading-snug">{job.jobTitle}</div>
              <div className="text-sm text-muted-foreground flex items-center gap-3 mt-0.5">
                <span className="flex items-center gap-1">
                  <Building2 className="h-3 w-3" />
                  {job.company}
                </span>
                {job.location ? (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {job.location}
                  </span>
                ) : null}
                {job.salaryRange ? (
                  <span className="text-foreground font-medium">{job.salaryRange}</span>
                ) : null}
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-1.5 shrink-0">
              {job.jobUrl ? (
                <Button variant="outline" size="sm" className="h-8 text-xs" asChild>
                  <a href={job.jobUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3 w-3 mr-1" />
                    View
                  </a>
                </Button>
              ) : null}
              <Button variant="outline" size="sm" onClick={onPreview} className="h-8 text-xs">
                <Eye className="h-3 w-3 mr-1" />
                Open
              </Button>
              <Select
                value={job.status}
                onValueChange={(status) => update.mutate({ id: job.id, status })}
              >
                <SelectTrigger className="h-8 w-[110px] text-xs shrink-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {jobStatuses.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s.replace("_", " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                onClick={() => del.mutate(job.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {/* Badges row */}
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            {/* Match score badge */}
            {job.matchScore ? (
              <Badge variant="outline" className={cn(
                "text-[10px]",
                job.matchScore >= 70 ? "border-green-500/40 bg-green-50 text-green-700" :
                job.matchScore >= 40 ? "border-amber-500/40 bg-amber-50 text-amber-700" :
                "border-red-500/40 bg-red-50 text-red-700"
              )}>
                {job.matchScore}% match
              </Badge>
            ) : null}

            {job.createdAt ? (
              <Badge variant="outline" className="text-[10px] border-border bg-secondary/40 text-muted-foreground">
                <Clock className="h-2.5 w-2.5 mr-0.5" />
                {timeAgo(job.createdAt)}
              </Badge>
            ) : null}

            {/* DM category badges */}
            {dms.filter(d => categorizeDm(d) === "hr_talent").length > 0 ? (
              <Badge variant="outline" className="text-[10px] border-blue-500/40 bg-blue-50 text-blue-700">
                {dms.filter(d => categorizeDm(d) === "hr_talent").length} HR/Talent
              </Badge>
            ) : null}
            {dms.filter(d => categorizeDm(d) === "leadership").length > 0 ? (
              <Badge variant="outline" className="text-[10px] border-purple-500/40 bg-purple-50 text-purple-700">
                {dms.filter(d => categorizeDm(d) === "leadership").length} Leadership
              </Badge>
            ) : null}
            {dms.filter(d => categorizeDm(d) === "job_recruiter").length > 0 ? (
              <Badge variant="outline" className="text-[10px] border-amber-500/40 bg-amber-50 text-amber-700">
                {dms.filter(d => categorizeDm(d) === "job_recruiter").length} Job Recruiter
              </Badge>
            ) : null}

            {job.emailBody ? (
              <Badge variant="outline" className="text-[10px] border-primary/40 bg-primary/10 text-primary">
                Email drafted
              </Badge>
            ) : null}
            {job.source ? (
              <Badge variant="outline" className="text-[10px] border-border bg-secondary/40">
                via {job.source}
              </Badge>
            ) : null}

            {/* Expand DMs toggle - only show if DMs exist */}
            {dms.length > 0 ? (
              <button
                onClick={() => setExpanded(!expanded)}
                className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
              >
                {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                {dms.length} DMs{dmsWithEmail > 0 ? ` (${dmsWithEmail} with email)` : ""}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Expanded inline DMs */}
      {expanded && dms.length > 0 ? (
        <div className="mt-3 pt-3 border-t border-border space-y-2">
          {dms.map((dm, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 rounded-md bg-secondary/20 px-3 py-2"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm">{dm.name}</span>
                  <Badge variant="outline" className={cn(
                    "text-[9px] py-0",
                    categorizeDm(dm) === "hr_talent" && "border-blue-500/40 bg-blue-50 text-blue-700",
                    categorizeDm(dm) === "leadership" && "border-purple-500/40 bg-purple-50 text-purple-700",
                    categorizeDm(dm) === "job_recruiter" && "border-amber-500/40 bg-amber-50 text-amber-700",
                  )}>
                    {categorizeDm(dm) === "hr_talent" ? "HR" : categorizeDm(dm) === "leadership" ? "Lead" : "Recruiter"}
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground">{dm.title}</div>
                <div className="flex items-center gap-3 mt-1 text-xs">
                  {dm.email ? (
                    <span className="text-foreground inline-flex items-center gap-1">
                      <Mail className="h-3 w-3" />
                      {dm.email}
                    </span>
                  ) : null}
                  {dm.linkedin ? (
                    <a
                      href={dm.linkedin.startsWith("http") ? dm.linkedin : `https://${dm.linkedin}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Linkedin className="h-3 w-3" />
                      Profile
                    </a>
                  ) : null}
                  {dm.phone ? (
                    <span className="text-foreground inline-flex items-center gap-1">
                      <Phone className="h-3 w-3" />
                      {dm.phone}
                    </span>
                  ) : null}
                </div>
              </div>
              <DmActions
                dm={dm}
                jobId={job.id}
                dmIndex={idx}
                candidateYears={client.yearsExperience}
                enrichDm={enrichDm}
                generateEmail={generateEmail}
                applyTemplate={applyTemplate}
                onQueueOutreach={queueOutreach}
              />
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

function DmActions({
  dm,
  jobId,
  dmIndex,
  candidateYears,
  enrichDm,
  generateEmail,
  applyTemplate,
  onQueueOutreach,
}: {
  dm: DecisionMaker;
  jobId: string;
  dmIndex: number;
  candidateYears?: number | null;
  enrichDm: ReturnType<typeof useEnrichDm>;
  generateEmail: ReturnType<typeof useGenerateEmailForDm>;
  applyTemplate: ReturnType<typeof useApplyDmTemplate>;
  onQueueOutreach: (dm: DecisionMaker, type: "email" | "linkedin_connect" | "referral_ask") => void;
}) {
  const isThisDmLoading = enrichDm.isPending && enrichDm.variables?.dmIndex === dmIndex;
  const isThisDmGenerating =
    generateEmail.isPending && generateEmail.variables?.dmIndex === dmIndex;
  const isThisDmApplying =
    applyTemplate.isPending && applyTemplate.variables?.dmIndex === dmIndex;
  const isAnyLoading = enrichDm.isPending;

  const hasContact = !!(dm.email || dm.phone);
  const showFindEmail = !dm.enrichedAt && !dm.email;
  const showTryLinkedin = !!dm.linkedin && dm.enrichmentLevel !== "deep";
  // Terminal states: either we have contact info ("Enriched"), or we've
  // exhausted what we can try (no email, no phone, and either no linkedin
  // or we already burned the deep credit) — that's "No contact found".
  const fullyEnriched = !showFindEmail && !showTryLinkedin && hasContact;
  const noContactFound = !showFindEmail && !showTryLinkedin && !hasContact && !!dm.enrichedAt;

  return (
    <div className="flex flex-col gap-1 shrink-0">
      {showFindEmail ? (
        <Button
          size="sm"
          variant="outline"
          className="border-green-500/40 bg-green-50 text-green-700 hover:bg-green-100"
          disabled={isAnyLoading}
          onClick={() =>
            enrichDm.mutate(
              { jobMatchId: jobId, dmIndex, mode: "quick" },
              {
                onSuccess: (result) => {
                  if (result.foundEmail) {
                    toast.success(`Found email for ${result.dm.name}`);
                  } else if (result.foundPhone) {
                    toast.success(`Found phone for ${result.dm.name}`);
                  } else {
                    const domain = result.domainTried ? ` at ${result.domainTried}` : "";
                    toast.error(
                      `No email found for ${result.dm.name}${domain}. Try LinkedIn enrich or verify the company domain.`,
                      { duration: 6000 },
                    );
                  }
                },
                onError: (err: Error) => toast.error(err.message || "Enrichment failed"),
              },
            )
          }
        >
          {isThisDmLoading ? (
            <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
          ) : (
            <Mail className="h-3 w-3 mr-1" />
          )}
          Find email
        </Button>
      ) : null}
      {showTryLinkedin ? (
        <Button
          size="sm"
          variant="outline"
          className="border-blue-500/40 bg-blue-50 text-blue-700 hover:bg-blue-100"
          disabled={isAnyLoading}
          onClick={() =>
            enrichDm.mutate(
              { jobMatchId: jobId, dmIndex, linkedinUrl: dm.linkedin, mode: "deep" },
              {
                onSuccess: (result) => {
                  if (result.foundEmail && result.foundPhone) {
                    toast.success(`Found email + phone for ${result.dm.name} via LinkedIn`);
                  } else if (result.foundEmail) {
                    toast.success(`Found email for ${result.dm.name} via LinkedIn`);
                  } else if (result.foundPhone) {
                    toast.success(`Found phone for ${result.dm.name} via LinkedIn`);
                  } else {
                    toast.error(
                      `No contact found for ${result.dm.name} via LinkedIn enrich.`,
                      { duration: 6000 },
                    );
                  }
                },
                onError: (err: Error) => toast.error(err.message || "LinkedIn enrich failed"),
              },
            )
          }
        >
          {isThisDmLoading ? (
            <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
          ) : (
            <Linkedin className="h-3 w-3 mr-1" />
          )}
          Try LinkedIn
        </Button>
      ) : null}
      {fullyEnriched ? (
        <Badge variant="outline" className="text-[9px] border-green-500/40 bg-green-50 text-green-700 py-0.5 px-2">
          <Sparkles className="h-2.5 w-2.5 mr-1" />
          Enriched
        </Badge>
      ) : null}
      {noContactFound ? (
        <Badge variant="outline" className="text-[9px] border-amber-500/40 bg-amber-50 text-amber-700 py-0.5 px-2" title="Enrichment ran but Growthtoolkit returned no email or phone for this contact">
          No contact found
        </Badge>
      ) : null}
      {dm.email ? (
        <TemplatePicker
          kind="dm_variant"
          targetTitle={dm.title}
          candidateYears={candidateYears}
          isApplying={isThisDmApplying}
          buttonLabel="Apply template"
          variant="outline"
          size="sm"
          className="border-primary/40 text-primary hover:bg-primary/10"
          onPick={(tpl) =>
            applyTemplate.mutate(
              { jobId, dmIndex, templateId: tpl?.id },
              {
                onSuccess: () =>
                  toast.success(
                    tpl ? `Applied "${tpl.name}" for ${dm.name}` : `Auto-picked template for ${dm.name}`,
                  ),
                onError: (err: Error) => toast.error(err.message || "Failed to apply template"),
              },
            )
          }
        />
      ) : null}
      {dm.email ? (
        <Button
          size="sm"
          variant="ghost"
          className="text-muted-foreground hover:text-primary"
          disabled={isThisDmGenerating}
          title="Draft with AI (uses API credits — prefer template above)"
          onClick={() =>
            generateEmail.mutate(
              { jobId, dmIndex },
              {
                onSuccess: () => toast.success(`Email drafted for ${dm.name}`),
                onError: (err: Error) => toast.error(err.message || "Failed to draft email"),
              }
            )
          }
        >
          {isThisDmGenerating ? (
            <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
          ) : (
            <Wand2 className="h-3 w-3 mr-1" />
          )}
          AI draft
        </Button>
      ) : null}
      {dm.email ? (
        <Button size="sm" variant="outline" onClick={() => onQueueOutreach(dm, "email")}>
          <Send className="h-3 w-3 mr-1" />
          Queue email
        </Button>
      ) : null}
      <Button size="sm" variant="outline" onClick={() => onQueueOutreach(dm, "linkedin_connect")}>
        <Linkedin className="h-3 w-3 mr-1" />
        LI connect
      </Button>
      <Button size="sm" variant="ghost" onClick={() => onQueueOutreach(dm, "referral_ask")}>
        Ask referral
      </Button>
    </div>
  );
}

function JobDetail({ job, client }: { job: JobMatch; client: Client }) {
  const regen = useRegenerateEmail();
  const createOutreach = useCreateOutreach();
  const enrichDm = useEnrichDm();
  const generateEmail = useGenerateEmailForDm();
  const applyTemplate = useApplyDmTemplate();
  const [dmFilter, setDmFilter] = useState<"all" | "hr_talent" | "leadership" | "job_recruiter">("all");
  const dms = (() => {
    try {
      return JSON.parse(job.decisionMakers ?? "[]") as DecisionMaker[];
    } catch {
      return [];
    }
  })();

  const categorizeDm = (dm: DecisionMaker) => {
    if (dm.category) return dm.category;
    if (/recruiter|hr|talent|people|hiring/i.test(dm.title)) return "hr_talent";
    if (/founder|director|vp|ceo|cto|head|chief/i.test(dm.title)) return "leadership";
    return "hr_talent";
  };
  const hrCount = dms.filter(d => categorizeDm(d) === "hr_talent").length;
  const leaderCount = dms.filter(d => categorizeDm(d) === "leadership").length;
  const recruiterCount = dms.filter(d => categorizeDm(d) === "job_recruiter").length;
  const filteredDms = dmFilter === "all" ? dms : dms.filter(d => categorizeDm(d) === dmFilter);

  const queueOutreach = async (dm: DecisionMaker, channel: "email" | "linkedin_connect" | "referral_ask") => {
    let subject = job.emailSubject ?? "";
    let message = job.emailBody ?? "";

    if (channel === "linkedin_connect") {
      subject = "";
      message = `Hi ${dm.name.split(" ")[0]}, I came across your work at ${job.company} and was hoping to connect. I'm exploring roles in ${client.targetRoles ? JSON.parse(client.targetRoles)[0] : "your space"} and would love to learn more about the team.`;
    } else if (channel === "referral_ask") {
      subject = "";
      message = `Hi ${dm.name.split(" ")[0]}, I noticed you're at ${job.company}. I just applied for the ${job.jobTitle} role and would be incredibly grateful if you could share any insight on the team or pass along my profile internally. Happy to send across my CV.`;
    }

    await createOutreach.mutateAsync({
      clientId: client.id,
      jobMatchId: job.id,
      channel,
      targetName: dm.name,
      targetTitle: dm.title,
      targetCompany: job.company,
      targetEmail: dm.email,
      targetLinkedin: dm.linkedin,
      subject,
      message,
    });
    toast.success(`Queued ${channel.replace("_", " ")} to ${dm.name}`);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-3xl leading-none">
          {job.jobTitle}
        </DialogTitle>
        <div className="text-sm text-muted-foreground flex items-center gap-3 mt-1">
          <span>{job.company}</span>
          {job.location ? <span>· {job.location}</span> : null}
          {job.salaryRange ? <span className="text-foreground">· {job.salaryRange}</span> : null}
        </div>
      </DialogHeader>

      {job.jobDescription ? (
        <div className="rounded-lg bg-secondary/30 border border-border p-4 text-sm leading-relaxed">
          {job.jobDescription}
        </div>
      ) : null}

      {job.matchReason ? (
        <div className="border-l-2 border-primary/60 pl-4 py-1">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
            Why it's a match
          </div>
          <p className="text-sm">{job.matchReason}</p>
        </div>
      ) : null}

      <div>
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <h4 className="font-display text-xl">Decision makers</h4>
          <p className="text-[10px] text-muted-foreground">
            Pick 1-2 highest-potential contacts and click "Find email" to consume credits sparingly.
          </p>
          <div className="flex gap-1 ml-auto">
            <Button size="sm" variant={dmFilter === "all" ? "default" : "outline"} className="h-7 text-xs" onClick={() => setDmFilter("all")}>
              All ({dms.length})
            </Button>
            <Button size="sm" variant={dmFilter === "hr_talent" ? "default" : "outline"} className="h-7 text-xs border-blue-500/40 text-blue-700" onClick={() => setDmFilter("hr_talent")}>
              HR/Talent ({hrCount})
            </Button>
            <Button size="sm" variant={dmFilter === "leadership" ? "default" : "outline"} className="h-7 text-xs border-purple-500/40 text-purple-700" onClick={() => setDmFilter("leadership")}>
              Leadership ({leaderCount})
            </Button>
            {recruiterCount > 0 ? (
              <Button size="sm" variant={dmFilter === "job_recruiter" ? "default" : "outline"} className="h-7 text-xs border-amber-500/40 text-amber-700" onClick={() => setDmFilter("job_recruiter")}>
                Job Recruiter ({recruiterCount})
              </Button>
            ) : null}
          </div>
        </div>
        <div className="space-y-2">
          {filteredDms.map((dm) => {
            const originalIndex = dms.indexOf(dm);
            return (
            <div
              key={originalIndex}
              className="rounded-lg border border-border bg-secondary/20 p-3 flex items-start justify-between gap-3"
            >
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm">{dm.name}</div>
                <div className="text-xs text-muted-foreground">{dm.title}</div>
                <Badge variant="outline" className={cn(
                  "text-[9px] mt-1 py-0",
                  categorizeDm(dm) === "hr_talent" && "border-blue-500/40 bg-blue-50 text-blue-700",
                  categorizeDm(dm) === "leadership" && "border-purple-500/40 bg-purple-50 text-purple-700",
                  categorizeDm(dm) === "job_recruiter" && "border-amber-500/40 bg-amber-50 text-amber-700",
                )}>
                  {categorizeDm(dm) === "hr_talent" ? "HR/Talent" : categorizeDm(dm) === "leadership" ? "Leadership" : "Job Recruiter"}
                </Badge>
                <div className="flex items-center gap-3 mt-1.5 text-xs flex-wrap">
                  {dm.email ? (
                    <span className="text-foreground inline-flex items-center gap-1">
                      <Mail className="h-3 w-3" />
                      {dm.email}
                      {dm.emailVerified ? (
                        <Badge variant="outline" className="text-[9px] border-green-500/40 bg-green-50 text-green-700 ml-1 py-0">
                          verified
                        </Badge>
                      ) : null}
                      {dm.enrichmentMethod && dm.enrichmentMethod !== "none" ? (
                        <Badge variant="outline" className="text-[9px] border-slate-300 bg-slate-50 text-slate-600 ml-1 py-0">
                          via {dm.enrichmentMethod === "linkedin" ? "LinkedIn" : dm.enrichmentMethod === "email_finder" ? "finder" : "pattern"}
                        </Badge>
                      ) : null}
                    </span>
                  ) : null}
                  {dm.linkedin ? (
                    <a
                      href={dm.linkedin.startsWith("http") ? dm.linkedin : `https://${dm.linkedin}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Linkedin className="h-3 w-3" />
                      Profile
                    </a>
                  ) : null}
                  {dm.phone ? (
                    <span className="text-foreground inline-flex items-center gap-1">
                      <Phone className="h-3 w-3" />
                      {dm.phone}
                    </span>
                  ) : null}
                </div>
                {dm.enrichedAt ? (
                  <div className="text-[10px] text-muted-foreground mt-1">
                    {dm.email || dm.phone ? "Enriched" : "Tried"} {new Date(dm.enrichedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    {dm.enrichmentLevel === "deep" ? " (full)" : ""}
                    {!dm.email && !dm.phone ? " · no contact returned" : ""}
                  </div>
                ) : null}
                {!dm.email && dm.mxProvider === "google" && dm.linkedin ? (
                  <div className="text-[10px] text-amber-700 mt-0.5">
                    Google Workspace MX — pattern verify is blind. Try LinkedIn for a direct unlock.
                  </div>
                ) : null}
                {!dm.email && dm.mxProvider === "google" && !dm.linkedin ? (
                  <div className="text-[10px] text-amber-700 mt-0.5">
                    Google Workspace MX — verifier can't probe. Find a LinkedIn URL to enrich directly.
                  </div>
                ) : null}
              </div>
              <DmActions
                dm={dm}
                jobId={job.id}
                dmIndex={originalIndex}
                candidateYears={client.yearsExperience}
                enrichDm={enrichDm}
                generateEmail={generateEmail}
                applyTemplate={applyTemplate}
                onQueueOutreach={queueOutreach}
              />
            </div>
            );
          })}
        </div>
      </div>

      {job.emailBody ? (
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="font-display text-xl">Drafted outreach email</h4>
            <Button
              size="sm"
              variant="outline"
              onClick={() => regen.mutate(job.id)}
              disabled={regen.isPending}
            >
              <RefreshCw className="h-3 w-3 mr-1.5" />
              Regenerate
            </Button>
          </div>
          {job.emailSubject ? (
            <div className="rounded-t-lg bg-secondary/40 px-4 py-2 border border-border text-sm">
              <span className="text-muted-foreground">Subject:</span> {job.emailSubject}
            </div>
          ) : null}
          <div className="rounded-b-lg bg-secondary/20 border border-border border-t-0 p-4 text-sm whitespace-pre-wrap leading-relaxed">
            {job.emailBody}
          </div>
        </div>
      ) : null}
    </>
  );
}
