import { useState, useRef, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCsvJobUpload, useCsvJobs, useScheduleBatch } from "@/hooks/useCsvJobs";
import { useBackfillDms, useRegenerateEmail, useGenerateEmailForDm, useDeleteJob, useUpdateJob } from "@/hooks/useJobs";
import { useEnrichDm } from "@/hooks/useEnrich";
import { useApplyDmTemplate } from "@/hooks/useTemplates";
import { useCreateOutreach } from "@/hooks/useOutreach";
import { TemplatePicker } from "./TemplatePicker";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import type { Client, JobMatch, DecisionMaker } from "@/types";
import {
  Upload,
  Building2,
  Users,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  MapPin,
  Calendar,
  RefreshCw,
  Mail,
  Linkedin,
  Phone,
  Send,
  Zap,
  Wand2,
  Eye,
  Sparkles,
  Trash2,
  CalendarDays,
  CheckSquare,
  Square,
  UserPlus,
  Clock,
} from "lucide-react";

function parseDms(raw?: string | null): DecisionMaker[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function categorizeDm(dm: DecisionMaker): "hr_talent" | "leadership" | "job_recruiter" {
  if (dm.category) return dm.category;
  if (/recruiter|hr|talent|people|hiring/i.test(dm.title)) return "hr_talent";
  if (/founder|director|vp|ceo|cto|head|chief/i.test(dm.title)) return "leadership";
  return "hr_talent";
}

export function CsvJobsPanel({ client }: { client: Client }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const upload = useCsvJobUpload();
  const backfillDms = useBackfillDms();
  const deleteJob = useDeleteJob();
  const [autoRefetchUntil, setAutoRefetchUntil] = useState<number | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "unscheduled" | "addedToday" | "addedThisWeek">("all");
  const [selectedJobs, setSelectedJobs] = useState<Set<string>>(new Set());
  const [isSelecting, setIsSelecting] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const scheduleBatch = useScheduleBatch();

  const shouldAutoRefetch =
    autoRefetchUntil !== null && Date.now() < autoRefetchUntil;

  const baseFilters = dateFilter === "today"
    ? { date: new Date().toISOString().slice(0, 10) }
    : dateFilter === "unscheduled"
    ? { unscheduled: true }
    : dateFilter === "addedToday"
    ? { addedToday: true }
    : dateFilter === "addedThisWeek"
    ? { addedThisWeek: true }
    : undefined;

  const filters = showAll
    ? { ...baseFilters, showAll: true }
    : baseFilters;

  const {
    data: csvJobs,
    isPending,
  } = useCsvJobs(client.id, shouldAutoRefetch ? 5000 : false, filters);

  // Clear the auto-refetch timer when it expires
  useEffect(() => {
    if (!autoRefetchUntil) return;
    const remaining = autoRefetchUntil - Date.now();
    if (remaining <= 0) {
      setAutoRefetchUntil(null);
      return;
    }
    const timer = setTimeout(() => setAutoRefetchUntil(null), remaining);
    return () => clearTimeout(timer);
  }, [autoRefetchUntil]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    upload.mutate(
      { clientId: client.id, file },
      {
        onSuccess: (data) => {
          const parts = [`${data.saved} saved`];
          if (data.skippedDuplicate > 0) parts.push(`${data.skippedDuplicate} duplicates`);
          if (data.skippedMissing > 0) parts.push(`${data.skippedMissing} missing title/company`);
          const platformLabel = data.detectedPlatform && data.detectedPlatform !== "unknown"
            ? ` (detected: ${data.detectedPlatform})`
            : "";
          toast.success(`Uploaded ${data.total} rows: ${parts.join(", ")}${platformLabel}`);
          setAutoRefetchUntil(Date.now() + 5_000);
        },
        onError: (err: Error) => {
          toast.error(err.message || "Upload failed");
        },
      }
    );

    // Reset the input so re-uploading the same file works
    e.target.value = "";
  };

  return (
    <div className="space-y-5">
      {/* Header + Upload area */}
      <Card className="p-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h3 className="font-display text-2xl">CSV Job Import</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-md">
              Upload a job CSV from any platform to bulk-import roles. Review and delete
              irrelevant jobs, then click 'Find Decision Makers' to discover
              contacts.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {(csvJobs?.length ?? 0) > 0 ? (
              <Button
                variant="outline"
                disabled={backfillDms.isPending}
                onClick={() =>
                  backfillDms.mutate(client.id, {
                    onSuccess: (data) =>
                      data.total === 0
                        ? toast.info(
                            "All jobs already have decision makers"
                          )
                        : toast.success(
                            `Found decision makers for ${data.enriched}/${data.total} jobs`
                          ),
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
                Find Decision Makers
              </Button>
            ) : null}
          </div>
        </div>

        <Separator className="my-4" />

        {/* Upload zone */}
        <div
          className="border-2 border-dashed border-border rounded-lg p-8 flex flex-col items-center justify-center gap-3 hover:border-primary/40 transition-colors cursor-pointer"
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={handleFileSelect}
          />
          {upload.isPending ? (
            <>
              <Loader2 className="h-8 w-8 text-primary animate-spin" />
              <p className="text-sm text-muted-foreground">
                Uploading and processing CSV...
              </p>
            </>
          ) : (
            <>
              <FileSpreadsheet className="h-8 w-8 text-muted-foreground" />
              <div className="text-center">
                <p className="text-sm font-medium">
                  Click to upload a CSV file
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Supports LinkedIn, Indeed, Naukri, Instahyre, Wellfound, Glassdoor & more
                </p>
              </div>
              <Button variant="outline" size="sm" className="mt-1">
                <Upload className="h-4 w-4 mr-1.5" />
                Choose file
              </Button>
            </>
          )}
        </div>

        {shouldAutoRefetch ? (
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" />
            Auto-refreshing to pick up new decision makers...
          </div>
        ) : null}
      </Card>

      {/* Filter tabs & batch actions */}
      {(csvJobs?.length ?? 0) > 0 || dateFilter !== "all" ? (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex gap-1 flex-wrap">
            <Button size="sm" variant={dateFilter === "all" ? "default" : "outline"} className="h-8 text-xs" onClick={() => { setDateFilter("all"); setSelectedJobs(new Set()); }}>
              All
            </Button>
            <Button size="sm" variant={dateFilter === "addedToday" ? "default" : "outline"} className="h-8 text-xs" onClick={() => { setDateFilter("addedToday"); setSelectedJobs(new Set()); }}>
              Added Today
            </Button>
            <Button size="sm" variant={dateFilter === "addedThisWeek" ? "default" : "outline"} className="h-8 text-xs" onClick={() => { setDateFilter("addedThisWeek"); setSelectedJobs(new Set()); }}>
              This Week
            </Button>
            <Button size="sm" variant={dateFilter === "today" ? "default" : "outline"} className="h-8 text-xs" onClick={() => { setDateFilter("today"); setSelectedJobs(new Set()); }}>
              <CalendarDays className="h-3 w-3 mr-1" />
              Scheduled Today
            </Button>
            <Button size="sm" variant={dateFilter === "unscheduled" ? "default" : "outline"} className="h-8 text-xs" onClick={() => { setDateFilter("unscheduled"); setSelectedJobs(new Set()); }}>
              Unscheduled
            </Button>
            <Button
              size="sm"
              variant={showAll ? "default" : "outline"}
              className="h-8 text-xs"
              onClick={() => setShowAll(!showAll)}
            >
              {showAll ? "Showing all" : "Show all statuses"}
            </Button>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => { setIsSelecting(!isSelecting); setSelectedJobs(new Set()); }}>
              {isSelecting ? "Cancel" : "Select"}
            </Button>
            {isSelecting && selectedJobs.size > 0 ? (
              <ScheduleDatePicker
                count={selectedJobs.size}
                onSchedule={(date) => {
                  scheduleBatch.mutate(
                    { jobIds: Array.from(selectedJobs), date },
                    {
                      onSuccess: (data) => {
                        toast.success(`Scheduled ${data.updated} jobs`);
                        setSelectedJobs(new Set());
                        setIsSelecting(false);
                      },
                      onError: (err: Error) => toast.error(err.message || "Schedule failed"),
                    }
                  );
                }}
                isPending={scheduleBatch.isPending}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Progress summary */}
      {(csvJobs?.length ?? 0) > 0 ? (() => {
        const totalJobs = csvJobs!.length;
        const totalQueued = csvJobs!.reduce((s, j) => s + (j.outreachQueuedCount ?? 0), 0);
        const totalSent = csvJobs!.reduce((s, j) => s + (j.outreachSentCount ?? 0), 0);
        const jobsWithOutreach = csvJobs!.filter((j) => (j.outreachTotalCount ?? 0) > 0).length;
        return (totalQueued > 0 || totalSent > 0) ? (
          <div className="flex items-center gap-3 text-xs text-muted-foreground px-1">
            <span>{totalJobs} jobs</span>
            <span className="text-muted-foreground/40">·</span>
            <span>{jobsWithOutreach} with outreach</span>
            {totalQueued > 0 ? (
              <>
                <span className="text-muted-foreground/40">·</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-400" />{totalQueued} queued</span>
              </>
            ) : null}
            {totalSent > 0 ? (
              <>
                <span className="text-muted-foreground/40">·</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" />{totalSent} sent</span>
              </>
            ) : null}
          </div>
        ) : null;
      })() : null}

      {/* Job cards list */}
      {isPending ? (
        <p className="text-sm text-muted-foreground">Loading CSV jobs...</p>
      ) : (csvJobs?.length ?? 0) === 0 ? (
        <Card className="p-10 text-center">
          <FileSpreadsheet className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
          <div className="font-display text-2xl mb-1">No CSV jobs yet</div>
          <p className="text-sm text-muted-foreground mb-5">
            Upload a job CSV above to populate the pipeline.
          </p>
        </Card>
      ) : (
        <div className="space-y-2">
          {csvJobs!.map((job) => {
            const dms = parseDms(job.decisionMakers);
            const hasOutreach = (job.outreachTotalCount ?? 0) > 0;
            return (
              <Card
                key={job.id}
                className={cn(
                  "p-4 hover:border-primary/30 transition-colors cursor-pointer",
                  hasOutreach && "border-l-2 border-l-primary/40"
                )}
                onClick={() => setPreviewId(job.id)}
              >
                <div className="flex items-start gap-4">
                  {isSelecting ? (
                    <button
                      className="shrink-0 mt-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedJobs(prev => {
                          const next = new Set(prev);
                          if (next.has(job.id)) next.delete(job.id);
                          else next.add(job.id);
                          return next;
                        });
                      }}
                    >
                      {selectedJobs.has(job.id) ? (
                        <CheckSquare className="h-5 w-5 text-primary" />
                      ) : (
                        <Square className="h-5 w-5 text-muted-foreground" />
                      )}
                    </button>
                  ) : null}

                  {/* Company logo or fallback */}
                  <div className="h-10 w-10 rounded-lg border border-border bg-secondary/30 flex items-center justify-center shrink-0 overflow-hidden">
                    {job.companyLogo ? (
                      <img
                        src={job.companyLogo}
                        alt={job.company}
                        className="h-10 w-10 rounded-lg object-contain"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                          (
                            e.target as HTMLImageElement
                          ).parentElement!.innerHTML =
                            '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-muted-foreground"><rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/></svg>';
                        }}
                      />
                    ) : (
                      <Building2 className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>

                  {/* Job details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-medium text-base leading-snug">
                          {job.jobTitle}
                        </div>
                        <div className="text-sm text-muted-foreground flex items-center gap-3 mt-0.5 flex-wrap">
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
                        </div>
                      </div>

                      {/* External link + Open button */}
                      <div className="flex gap-1 shrink-0">
                        {job.jobUrl ? (
                          <a
                            href={job.jobUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Button variant="outline" size="sm" className="h-8 text-xs">
                              <ExternalLink className="h-3 w-3 mr-1" />
                              View
                            </Button>
                          </a>
                        ) : null}
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewId(job.id);
                          }}
                        >
                          <Eye className="h-3 w-3 mr-1" />
                          Open
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs text-destructive hover:text-destructive"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete this job?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This will permanently remove {job.jobTitle} at {job.company} from the pipeline.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => deleteJob.mutate(job.id, {
                                  onSuccess: () => toast.success("Job deleted"),
                                  onError: (err: Error) => toast.error(err.message || "Delete failed"),
                                })}
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>

                    {/* Badges row */}
                    <div className="flex items-center gap-2 mt-3 flex-wrap">
                      {dms.length > 0 ? (
                        <Badge
                          variant="outline"
                          className="text-[10px] border-emerald-500/40 bg-emerald-50 text-emerald-700"
                        >
                          <Users className="h-3 w-3 mr-1" />
                          {dms.length} DM{dms.length !== 1 ? "s" : ""}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-[10px] border-border bg-secondary/40 text-muted-foreground"
                        >
                          <Users className="h-3 w-3 mr-1" />
                          DMs pending
                        </Badge>
                      )}
                      {job.emailBody ? (
                        <Badge
                          variant="outline"
                          className="text-[10px] border-primary/40 bg-primary/10 text-primary"
                        >
                          Email drafted
                        </Badge>
                      ) : null}
                      {job.matchScore != null ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px]",
                            job.matchScore >= 70 && "border-emerald-500/40 bg-emerald-50 text-emerald-700",
                            job.matchScore >= 40 && job.matchScore < 70 && "border-amber-500/40 bg-amber-50 text-amber-700",
                            job.matchScore < 40 && "border-red-500/40 bg-red-50 text-red-700",
                          )}
                        >
                          {job.matchScore}% match
                        </Badge>
                      ) : null}
                      {(job.outreachQueuedCount ?? 0) > 0 ? (
                        <Badge
                          variant="outline"
                          className="text-[10px] border-blue-500/40 bg-blue-50 text-blue-700"
                        >
                          <Clock className="h-3 w-3 mr-1" />
                          {job.outreachQueuedCount} queued
                        </Badge>
                      ) : null}
                      {(job.outreachSentCount ?? 0) > 0 ? (
                        <Badge
                          variant="outline"
                          className="text-[10px] border-green-600/40 bg-green-50 text-green-700"
                        >
                          <Send className="h-3 w-3 mr-1" />
                          {job.outreachSentCount} sent
                        </Badge>
                      ) : null}
                      {job.scheduledDate ? (
                        <Badge variant="outline" className="text-[10px] border-blue-500/40 bg-blue-50 text-blue-700">
                          <CalendarDays className="h-3 w-3 mr-1" />
                          {new Date(job.scheduledDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                        </Badge>
                      ) : null}
                      {job.status && job.status !== "new" ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px]",
                            job.status === "applied" && "border-blue-500/40 bg-blue-50 text-blue-700",
                            job.status === "followed_up" && "border-purple-500/40 bg-purple-50 text-purple-700",
                            job.status === "interviewing" && "border-emerald-500/40 bg-emerald-50 text-emerald-700",
                            job.status === "offer" && "border-green-600/40 bg-green-50 text-green-700",
                            job.status === "rejected" && "border-red-500/40 bg-red-50 text-red-700",
                          )}
                        >
                          {job.status.replace("_", " ")}
                        </Badge>
                      ) : null}
                      {job.source ? (
                        <Badge
                          variant="outline"
                          className="text-[10px] border-border bg-secondary/40"
                        >
                          via {job.source}
                        </Badge>
                      ) : null}
                      {job.postedAt ? (
                        <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {new Date(job.postedAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!previewId} onOpenChange={(o) => { if (!o) setPreviewId(null); }}>
        <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
          {previewId && csvJobs?.find((j) => j.id === previewId) ? (
            <CsvJobDetail job={csvJobs.find((j) => j.id === previewId)!} client={client} />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  ScheduleDatePicker — popover to pick a date for batch scheduling   */
/* ------------------------------------------------------------------ */

function ScheduleDatePicker({ count, onSchedule, isPending }: { count: number; onSchedule: (date: string) => void; isPending: boolean }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="default" className="h-8 text-xs">
          <CalendarDays className="h-3 w-3 mr-1" />
          Schedule {count} jobs
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-3" align="end">
        <div className="space-y-2">
          <p className="text-xs font-medium">Pick a date for {count} job{count !== 1 ? "s" : ""}</p>
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-8 text-xs"
          />
          <Button size="sm" className="w-full h-8 text-xs" disabled={isPending} onClick={() => onSchedule(date)}>
            {isPending ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : null}
            Confirm
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/* ------------------------------------------------------------------ */
/*  CsvJobDetail — full detail view inside the dialog                  */
/* ------------------------------------------------------------------ */

function CsvJobDetail({ job, client }: { job: JobMatch; client: Client }) {
  const regen = useRegenerateEmail();
  const createOutreach = useCreateOutreach();
  const enrichDm = useEnrichDm();
  const generateEmail = useGenerateEmailForDm();
  const applyTemplate = useApplyDmTemplate();
  const updateJob = useUpdateJob();
  const [dmFilter, setDmFilter] = useState<"all" | "hr_talent" | "leadership" | "job_recruiter">("all");
  const [showAddDm, setShowAddDm] = useState(false);
  const [newDmName, setNewDmName] = useState("");
  const [newDmTitle, setNewDmTitle] = useState("");
  const [newDmEmail, setNewDmEmail] = useState("");
  const [newDmLinkedin, setNewDmLinkedin] = useState("");
  const [newDmCategory, setNewDmCategory] = useState<"hr_talent" | "leadership" | "job_recruiter">("hr_talent");

  const dms = parseDms(job.decisionMakers);
  const hrCount = dms.filter((d) => categorizeDm(d) === "hr_talent").length;
  const leaderCount = dms.filter((d) => categorizeDm(d) === "leadership").length;
  const recruiterCount = dms.filter((d) => categorizeDm(d) === "job_recruiter").length;
  const filteredDms = dmFilter === "all" ? dms : dms.filter((d) => categorizeDm(d) === dmFilter);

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

  const handleAddDm = () => {
    if (!newDmName.trim()) return;
    const existingDms = parseDms(job.decisionMakers);
    const newDm: DecisionMaker = {
      name: newDmName.trim(),
      title: newDmTitle.trim(),
      ...(newDmEmail.trim() ? { email: newDmEmail.trim() } : {}),
      ...(newDmLinkedin.trim() ? { linkedin: newDmLinkedin.trim() } : {}),
      category: newDmCategory,
    };
    updateJob.mutate(
      { id: job.id, decisionMakers: [...existingDms, newDm] },
      {
        onSuccess: () => {
          toast.success(`Added ${newDm.name} as decision maker`);
          setShowAddDm(false);
          setNewDmName("");
          setNewDmTitle("");
          setNewDmEmail("");
          setNewDmLinkedin("");
          setNewDmCategory("hr_talent");
        },
        onError: (err: Error) => toast.error(err.message || "Failed to add DM"),
      },
    );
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
          {job.jobUrl ? (
            <a
              href={job.jobUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline inline-flex items-center gap-1"
            >
              <ExternalLink className="h-3 w-3" />
              View posting
            </a>
          ) : null}
        </div>
      </DialogHeader>

      {job.matchReason ? (() => {
        try {
          const reasons = JSON.parse(job.matchReason);
          return (
            <div className="flex gap-2 flex-wrap">
              <Badge variant="outline" className="text-[9px]">Title: {reasons.title}/40</Badge>
              <Badge variant="outline" className="text-[9px]">Location: {reasons.location}/20</Badge>
              <Badge variant="outline" className="text-[9px]">Skills: {reasons.skills}/20</Badge>
              <Badge variant="outline" className="text-[9px]">Experience: {reasons.experience}/20</Badge>
            </div>
          );
        } catch { return null; }
      })() : null}

      {job.jobDescription ? (
        <div className="rounded-lg bg-secondary/30 border border-border p-4 text-sm leading-relaxed max-h-40 overflow-y-auto">
          {job.jobDescription}
        </div>
      ) : null}

      {/* Decision makers */}
      <div>
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <h4 className="font-display text-xl">Decision makers</h4>
          <p className="text-[10px] text-muted-foreground">
            Pick 1-2 highest-potential contacts and click "Find email" to consume credits sparingly.
          </p>
          <div className="flex gap-1 ml-auto flex-wrap">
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
            <Button size="sm" variant="outline" className="h-7 text-xs border-dashed" onClick={() => setShowAddDm(true)}>
              <UserPlus className="h-3 w-3 mr-1" />
              Add DM
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          {filteredDms.map((dm) => {
            const originalIndex = dms.indexOf(dm);
            const isThisDmLoading = enrichDm.isPending && enrichDm.variables?.dmIndex === originalIndex;
            const isThisDmGenerating = generateEmail.isPending && generateEmail.variables?.dmIndex === originalIndex;
            const isThisDmApplying = applyTemplate.isPending && applyTemplate.variables?.dmIndex === originalIndex;
            const isAnyLoading = enrichDm.isPending;

            const hasContact = !!(dm.email || dm.phone);
            const showFindEmail = !dm.enrichedAt && !dm.email;
            const showTryLinkedin = !!dm.linkedin && dm.enrichmentLevel !== "deep";
            const fullyEnriched = !showFindEmail && !showTryLinkedin && hasContact;
            const noContactFound = !showFindEmail && !showTryLinkedin && !hasContact && !!dm.enrichedAt;

            return (
              <div
                key={originalIndex}
                className="rounded-lg border border-border bg-secondary/20 p-3 flex items-start justify-between gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm">{dm.name}</div>
                  <div className="text-xs text-muted-foreground">{dm.title}</div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[9px] mt-1 py-0",
                      categorizeDm(dm) === "hr_talent" && "border-blue-500/40 bg-blue-50 text-blue-700",
                      categorizeDm(dm) === "leadership" && "border-purple-500/40 bg-purple-50 text-purple-700",
                      categorizeDm(dm) === "job_recruiter" && "border-amber-500/40 bg-amber-50 text-amber-700",
                    )}
                  >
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
                      {dm.email || dm.phone ? "Enriched" : "Tried"}{" "}
                      {new Date(dm.enrichedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                      {dm.enrichmentLevel === "deep" ? " (full)" : ""}
                      {!dm.email && !dm.phone ? " - no contact returned" : ""}
                    </div>
                  ) : null}
                  {!dm.email && dm.mxProvider === "google" && dm.linkedin ? (
                    <div className="text-[10px] text-amber-700 mt-0.5">
                      Google Workspace MX -- pattern verify is blind. Try LinkedIn for a direct unlock.
                    </div>
                  ) : null}
                  {!dm.email && dm.mxProvider === "google" && !dm.linkedin ? (
                    <div className="text-[10px] text-amber-700 mt-0.5">
                      Google Workspace MX -- verifier can't probe. Find a LinkedIn URL to enrich directly.
                    </div>
                  ) : null}
                </div>

                {/* DM action buttons */}
                <div className="flex flex-col gap-1 shrink-0">
                  {showFindEmail ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-green-500/40 bg-green-50 text-green-700 hover:bg-green-100"
                      disabled={isAnyLoading}
                      onClick={() =>
                        enrichDm.mutate(
                          { jobMatchId: job.id, dmIndex: originalIndex, mode: "quick" },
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
                          { jobMatchId: job.id, dmIndex: originalIndex, linkedinUrl: dm.linkedin, mode: "deep" },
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
                    <Badge
                      variant="outline"
                      className="text-[9px] border-amber-500/40 bg-amber-50 text-amber-700 py-0.5 px-2"
                      title="Enrichment ran but returned no email or phone for this contact"
                    >
                      No contact found
                    </Badge>
                  ) : null}
                  {dm.email ? (
                    <TemplatePicker
                      kind="dm_variant"
                      targetTitle={dm.title}
                      candidateYears={client.yearsExperience}
                      isApplying={isThisDmApplying}
                      buttonLabel="Apply template"
                      variant="outline"
                      size="sm"
                      className="border-primary/40 text-primary hover:bg-primary/10"
                      onPick={(tpl) =>
                        applyTemplate.mutate(
                          { jobId: job.id, dmIndex: originalIndex, templateId: tpl?.id },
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
                      variant={job.emailBody ? "ghost" : "default"}
                      className={cn(
                        job.emailBody
                          ? "text-muted-foreground hover:text-primary"
                          : "bg-violet-600 hover:bg-violet-700 text-white"
                      )}
                      disabled={isThisDmGenerating}
                      title="Generate a personalized email draft using AI"
                      onClick={() =>
                        generateEmail.mutate(
                          { jobId: job.id, dmIndex: originalIndex },
                          {
                            onSuccess: () => toast.success(`Email drafted for ${dm.name}`),
                            onError: (err: Error) => toast.error(err.message || "Failed to draft email"),
                          },
                        )
                      }
                    >
                      {isThisDmGenerating ? (
                        <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
                      ) : (
                        <Wand2 className="h-3 w-3 mr-1" />
                      )}
                      {job.emailBody ? "Rewrite with AI" : "Write with AI"}
                    </Button>
                  ) : null}
                  {dm.email ? (
                    <Button size="sm" variant="outline" onClick={() => queueOutreach(dm, "email")}>
                      <Send className="h-3 w-3 mr-1" />
                      Queue email
                    </Button>
                  ) : null}
                  <Button size="sm" variant="outline" onClick={() => queueOutreach(dm, "linkedin_connect")}>
                    <Linkedin className="h-3 w-3 mr-1" />
                    LI connect
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => queueOutreach(dm, "referral_ask")}>
                    Ask referral
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Dialog open={showAddDm} onOpenChange={setShowAddDm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add decision maker</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Name *</Label>
              <Input
                placeholder="Full name"
                value={newDmName}
                onChange={(e) => setNewDmName(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs">Title</Label>
              <Input
                placeholder="e.g. HR Manager, VP Engineering"
                value={newDmTitle}
                onChange={(e) => setNewDmTitle(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs">Email</Label>
              <Input
                type="email"
                placeholder="name@company.com"
                value={newDmEmail}
                onChange={(e) => setNewDmEmail(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs">LinkedIn URL</Label>
              <Input
                placeholder="https://linkedin.com/in/..."
                value={newDmLinkedin}
                onChange={(e) => setNewDmLinkedin(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs">Category</Label>
              <Select value={newDmCategory} onValueChange={(v) => setNewDmCategory(v as "hr_talent" | "leadership" | "job_recruiter")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hr_talent">HR / Talent</SelectItem>
                  <SelectItem value="leadership">Leadership</SelectItem>
                  <SelectItem value="job_recruiter">Job Recruiter</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button className="w-full" onClick={handleAddDm} disabled={!newDmName.trim() || updateJob.isPending}>
              {updateJob.isPending ? <RefreshCw className="h-3 w-3 mr-1 animate-spin" /> : <UserPlus className="h-3 w-3 mr-1" />}
              Add decision maker
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Drafted email section */}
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
