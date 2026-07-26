import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useEnrichDm } from "@/hooks/useEnrich";
import { useGenerateEmailForDm } from "@/hooks/useJobs";
import { useApplyDmTemplate } from "@/hooks/useTemplates";
import { useCreateOutreach } from "@/hooks/useOutreach";
import { TemplatePicker } from "./TemplatePicker";
import type { Client, JobMatch, DecisionMaker } from "@/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Mail,
  Linkedin,
  Send,
  RefreshCw,
  Building2,
  Phone,
  Users,
  Wand2,
  Search,
  ExternalLink,
} from "lucide-react";

const LOGO_TOKEN = "pk_dL7NgnT3Rp6ltCAYZZzs_g";
function companyLogoUrl(job: JobMatch): string {
  if (job.companyLogo) return job.companyLogo;
  const domain = job.company.toLowerCase().replace(/[^a-z0-9]/g, "") + ".com";
  return `https://img.logo.dev/${domain}?token=${LOGO_TOKEN}&size=80&format=png`;
}

function categorizeDm(dm: DecisionMaker): "hr_talent" | "leadership" | "job_recruiter" {
  if (dm.category) return dm.category;
  if (/recruiter|hr|talent|people|hiring/i.test(dm.title)) return "hr_talent";
  if (/founder|director|vp|ceo|cto|head|chief/i.test(dm.title)) return "leadership";
  return "hr_talent";
}

interface DmRow {
  job: JobMatch;
  dm: DecisionMaker;
  dmIndex: number;
  category: "hr_talent" | "leadership" | "job_recruiter";
}

export function DmCommandCenter({ jobs, client }: { jobs: JobMatch[]; client: Client }) {
  const [categoryFilter, setCategoryFilter] = useState<"all" | "hr_talent" | "leadership" | "job_recruiter">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "needs_email" | "has_email" | "no_contact">("all");
  const [search, setSearch] = useState("");

  const enrichDm = useEnrichDm();
  const generateEmail = useGenerateEmailForDm();
  const applyTemplate = useApplyDmTemplate();
  const createOutreach = useCreateOutreach();

  const rows: DmRow[] = useMemo(() => {
    const result: DmRow[] = [];
    for (const job of jobs) {
      try {
        const dms = JSON.parse(job.decisionMakers ?? "[]") as DecisionMaker[];
        dms.forEach((dm, idx) => {
          result.push({ job, dm, dmIndex: idx, category: categorizeDm(dm) });
        });
      } catch { /* skip malformed */ }
    }
    return result.sort((a, b) => (b.job.matchScore ?? 0) - (a.job.matchScore ?? 0));
  }, [jobs]);

  const counts = useMemo(() => ({
    all: rows.length,
    hr_talent: rows.filter((r) => r.category === "hr_talent").length,
    leadership: rows.filter((r) => r.category === "leadership").length,
    job_recruiter: rows.filter((r) => r.category === "job_recruiter").length,
  }), [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (categoryFilter !== "all" && r.category !== categoryFilter) return false;
      if (statusFilter === "needs_email" && (r.dm.enrichedAt || r.dm.email)) return false;
      if (statusFilter === "has_email" && !r.dm.email) return false;
      if (statusFilter === "no_contact" && !(r.dm.enrichedAt && !r.dm.email && !r.dm.phone)) return false;
      if (search) {
        const q = search.toLowerCase();
        if (
          !r.dm.name.toLowerCase().includes(q) &&
          !r.dm.title.toLowerCase().includes(q) &&
          !r.job.company.toLowerCase().includes(q) &&
          !r.job.jobTitle.toLowerCase().includes(q)
        ) return false;
      }
      return true;
    });
  }, [rows, categoryFilter, statusFilter, search]);

  const queueOutreach = async (row: DmRow, channel: "email" | "linkedin_connect" | "referral_ask") => {
    const { dm, job } = row;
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

  if (rows.length === 0) {
    return (
      <div className="text-center py-12">
        <Users className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
        <div className="font-display text-lg mb-1">No decision makers found</div>
        <p className="text-sm text-muted-foreground">Run "Find DMs" to discover hiring contacts for matched jobs.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Filter bar */}
      <div className="flex items-center gap-2 flex-wrap">
        <Button size="sm" variant={categoryFilter === "all" ? "default" : "outline"} className="h-7 text-xs" onClick={() => setCategoryFilter("all")}>
          All ({counts.all})
        </Button>
        <Button size="sm" variant={categoryFilter === "hr_talent" ? "default" : "outline"} className="h-7 text-xs border-blue-500/40 text-blue-700" onClick={() => setCategoryFilter("hr_talent")}>
          HR/Talent ({counts.hr_talent})
        </Button>
        <Button size="sm" variant={categoryFilter === "leadership" ? "default" : "outline"} className="h-7 text-xs border-purple-500/40 text-purple-700" onClick={() => setCategoryFilter("leadership")}>
          Leadership ({counts.leadership})
        </Button>
        {counts.job_recruiter > 0 ? (
          <Button size="sm" variant={categoryFilter === "job_recruiter" ? "default" : "outline"} className="h-7 text-xs border-amber-500/40 text-amber-700" onClick={() => setCategoryFilter("job_recruiter")}>
            Recruiter ({counts.job_recruiter})
          </Button>
        ) : null}

        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
          <SelectTrigger className="h-7 w-[140px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="needs_email">Needs email</SelectItem>
            <SelectItem value="has_email">Has email</SelectItem>
            <SelectItem value="no_contact">No contact</SelectItem>
          </SelectContent>
        </Select>

        <div className="relative ml-auto">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
          <Input
            placeholder="Search DMs..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-7 text-xs w-48 pl-7"
          />
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="text-center py-8 text-sm text-muted-foreground">
          No decision makers match filters
        </div>
      ) : (
        <div className="rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="h-9 text-[11px] px-3">Company</TableHead>
                <TableHead className="h-9 text-[11px] px-3">Job</TableHead>
                <TableHead className="h-9 text-[11px] px-3">Decision Maker</TableHead>
                <TableHead className="h-9 text-[11px] px-3 w-[70px]">Type</TableHead>
                <TableHead className="h-9 text-[11px] px-3">Contact</TableHead>
                <TableHead className="h-9 text-[11px] px-3 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row, i) => (
                <DmTableRow
                  key={`${row.job.id}-${row.dmIndex}`}
                  row={row}
                  client={client}
                  enrichDm={enrichDm}
                  generateEmail={generateEmail}
                  applyTemplate={applyTemplate}
                  onQueueOutreach={queueOutreach}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="text-[10px] text-muted-foreground">
        Showing {filtered.length} of {rows.length} decision makers across {jobs.length} jobs
      </div>
    </div>
  );
}

function DmTableRow({
  row,
  client,
  enrichDm,
  generateEmail,
  applyTemplate,
  onQueueOutreach,
}: {
  row: DmRow;
  client: Client;
  enrichDm: ReturnType<typeof useEnrichDm>;
  generateEmail: ReturnType<typeof useGenerateEmailForDm>;
  applyTemplate: ReturnType<typeof useApplyDmTemplate>;
  onQueueOutreach: (row: DmRow, channel: "email" | "linkedin_connect" | "referral_ask") => void;
}) {
  const { job, dm, dmIndex, category } = row;

  const isThisDmLoading = enrichDm.isPending && enrichDm.variables?.dmIndex === dmIndex && enrichDm.variables?.jobMatchId === job.id;
  const isThisDmApplying = applyTemplate.isPending && applyTemplate.variables?.dmIndex === dmIndex && applyTemplate.variables?.jobId === job.id;

  const hasContact = !!(dm.email || dm.phone);
  const showFindEmail = !dm.enrichedAt && !dm.email;
  const showTryLinkedin = !!dm.linkedin && dm.enrichmentLevel !== "deep";
  const fullyEnriched = !showFindEmail && !showTryLinkedin && hasContact;
  const noContactFound = !showFindEmail && !showTryLinkedin && !hasContact && !!dm.enrichedAt;

  return (
    <TableRow className="group">
      {/* Company */}
      <TableCell className="px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded border border-border bg-secondary/30 flex items-center justify-center shrink-0 overflow-hidden">
            <img
              src={companyLogoUrl(job)}
              alt={job.company}
              className="h-6 w-6 rounded object-contain"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
                (e.target as HTMLImageElement).parentElement!.querySelector(".logo-fallback")?.classList.remove("hidden");
              }}
            />
            <Building2 className="h-3.5 w-3.5 text-muted-foreground hidden logo-fallback" />
          </div>
          <span className="text-xs font-medium truncate max-w-[100px]">{job.company}</span>
        </div>
      </TableCell>

      {/* Job */}
      <TableCell className="px-3 py-2">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs truncate max-w-[160px]">{job.jobTitle}</span>
          {job.matchScore ? (
            <Badge variant="outline" className={cn(
              "text-[9px] w-fit py-0",
              job.matchScore >= 70 ? "border-green-500/40 bg-green-50 text-green-700" :
              job.matchScore >= 40 ? "border-amber-500/40 bg-amber-50 text-amber-700" :
              "border-red-500/40 bg-red-50 text-red-700"
            )}>
              {job.matchScore}%
            </Badge>
          ) : null}
        </div>
      </TableCell>

      {/* DM Name & Title */}
      <TableCell className="px-3 py-2">
        <div className="font-medium text-sm">{dm.name}</div>
        <div className="text-[11px] text-muted-foreground truncate max-w-[160px]">{dm.title}</div>
      </TableCell>

      {/* Type */}
      <TableCell className="px-3 py-2">
        <Badge variant="outline" className={cn(
          "text-[9px] py-0",
          category === "hr_talent" && "border-blue-500/40 bg-blue-50 text-blue-700",
          category === "leadership" && "border-purple-500/40 bg-purple-50 text-purple-700",
          category === "job_recruiter" && "border-amber-500/40 bg-amber-50 text-amber-700",
        )}>
          {category === "hr_talent" ? "HR" : category === "leadership" ? "Lead" : "Recruiter"}
        </Badge>
      </TableCell>

      {/* Contact */}
      <TableCell className="px-3 py-2">
        <div className="flex flex-col gap-0.5">
          {dm.email ? (
            <span className="text-xs text-foreground inline-flex items-center gap-1 truncate max-w-[180px]">
              <Mail className="h-3 w-3 shrink-0" />
              {dm.email}
            </span>
          ) : noContactFound ? (
            <span className="text-[10px] text-muted-foreground">No contact found</span>
          ) : !dm.enrichedAt ? (
            <span className="text-[10px] text-muted-foreground">—</span>
          ) : null}
          <div className="flex items-center gap-2">
            {dm.linkedin ? (
              <a
                href={dm.linkedin.startsWith("http") ? dm.linkedin : `https://${dm.linkedin}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline inline-flex items-center gap-0.5 text-[10px]"
              >
                <Linkedin className="h-3 w-3" />
                Profile
              </a>
            ) : null}
            {dm.phone ? (
              <span className="text-[10px] text-foreground inline-flex items-center gap-0.5">
                <Phone className="h-3 w-3" />
                {dm.phone}
              </span>
            ) : null}
          </div>
        </div>
      </TableCell>

      {/* Actions */}
      <TableCell className="px-3 py-2">
        <div className="flex items-center gap-1 justify-end flex-wrap">
          {showFindEmail ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-[10px] border-green-500/40 bg-green-50 text-green-700 hover:bg-green-100"
              disabled={enrichDm.isPending}
              onClick={() =>
                enrichDm.mutate(
                  { jobMatchId: job.id, dmIndex, mode: "quick" },
                  {
                    onSuccess: (result) => {
                      if (result.foundEmail) toast.success(`Found email for ${result.dm.name}`);
                      else if (result.foundPhone) toast.success(`Found phone for ${result.dm.name}`);
                      else toast.error(`No email found for ${result.dm.name}`, { duration: 5000 });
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
              className="h-7 text-[10px] border-blue-500/40 bg-blue-50 text-blue-700 hover:bg-blue-100"
              disabled={enrichDm.isPending}
              onClick={() =>
                enrichDm.mutate(
                  { jobMatchId: job.id, dmIndex, linkedinUrl: dm.linkedin, mode: "deep" },
                  {
                    onSuccess: (result) => {
                      if (result.foundEmail) toast.success(`Found email for ${result.dm.name} via LinkedIn`);
                      else if (result.foundPhone) toast.success(`Found phone for ${result.dm.name}`);
                      else toast.error(`No contact found for ${result.dm.name} via LinkedIn`, { duration: 5000 });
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
              Try LI
            </Button>
          ) : null}

          {dm.email ? (
            <>
              <TemplatePicker
                kind="dm_variant"
                targetTitle={dm.title}
                candidateYears={client.yearsExperience}
                isApplying={isThisDmApplying}
                buttonLabel="Template"
                variant="outline"
                size="sm"
                className="h-7 text-[10px] border-primary/40 text-primary hover:bg-primary/10"
                onPick={(tpl) =>
                  applyTemplate.mutate(
                    { jobId: job.id, dmIndex, templateId: tpl?.id },
                    {
                      onSuccess: () => toast.success(tpl ? `Applied "${tpl.name}"` : `Auto-picked template for ${dm.name}`),
                      onError: (err: Error) => toast.error(err.message || "Failed to apply template"),
                    },
                  )
                }
              />
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-[10px]"
                onClick={() => onQueueOutreach(row, "email")}
              >
                <Send className="h-3 w-3 mr-1" />
                Queue
              </Button>
            </>
          ) : null}

          {fullyEnriched ? (
            <Badge variant="outline" className="text-[9px] border-green-500/40 bg-green-50 text-green-700 py-0">
              Enriched
            </Badge>
          ) : null}

          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0 text-muted-foreground hover:text-blue-600"
            title="LinkedIn connect"
            onClick={() => onQueueOutreach(row, "linkedin_connect")}
          >
            <Linkedin className="h-3 w-3" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}
