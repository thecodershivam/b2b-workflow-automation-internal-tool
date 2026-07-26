import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAppliedJobs } from "@/hooks/useJobs";
import { useUpdateJob } from "@/hooks/useJobs";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import type { Client } from "@/types";
import { CheckCircle2, Building2, MapPin, ExternalLink, Clock, Mail, Loader2, Briefcase } from "lucide-react";

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function sourceLabel(source: string | null | undefined): string {
  if (!source) return "Unknown";
  if (source === "csv_upload") return "CSV";
  return source.charAt(0).toUpperCase() + source.slice(1);
}

function statusColor(status: string): string {
  switch (status) {
    case "applied": return "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200";
    case "followed_up": return "bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200";
    case "interviewing": return "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200";
    case "offer": return "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200";
    case "rejected": return "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200";
    default: return "bg-gray-100 text-gray-800";
  }
}

export function AppliedJobsPanel({ client }: { client: Client }) {
  const { data: jobs, isPending } = useAppliedJobs(client.id);
  const updateJob = useUpdateJob();

  const handleStatusChange = (jobId: string, newStatus: string) => {
    updateJob.mutate(
      { id: jobId, status: newStatus },
      {
        onSuccess: () => toast.success(`Status updated to ${newStatus}`),
        onError: (err: Error) => toast.error(err.message || "Failed to update status"),
      }
    );
  };

  const stats = {
    total: jobs?.length ?? 0,
    applied: jobs?.filter((j) => j.status === "applied").length ?? 0,
    interviewing: jobs?.filter((j) => j.status === "interviewing").length ?? 0,
    offers: jobs?.filter((j) => j.status === "offer").length ?? 0,
  };

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-semibold">Applied Jobs</h2>
        </div>
        {stats.total > 0 ? (
          <div className="flex gap-2 text-xs">
            <Badge variant="secondary">{stats.total} total</Badge>
            <Badge className="bg-blue-100 text-blue-800">{stats.applied} applied</Badge>
            {stats.interviewing > 0 ? <Badge className="bg-amber-100 text-amber-800">{stats.interviewing} interviewing</Badge> : null}
            {stats.offers > 0 ? <Badge className="bg-green-100 text-green-800">{stats.offers} offers</Badge> : null}
          </div>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground mb-5">
        Jobs where outreach emails have been sent. Track your application pipeline here.
      </p>

      {isPending ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin mr-2" />
          Loading applied jobs...
        </div>
      ) : !jobs?.length ? (
        <div className="text-center py-12 text-muted-foreground">
          <Briefcase className="h-10 w-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">No applied jobs yet.</p>
          <p className="text-xs mt-1">
            Jobs will appear here automatically when you send outreach emails.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="border rounded-lg p-4 hover:bg-muted/30 transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-medium text-sm truncate">{job.jobTitle}</h3>
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0">
                      {sourceLabel(job.source)}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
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
                    {job.jobUrl ? (
                      <a href={job.jobUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-foreground">
                        <ExternalLink className="h-3 w-3" />
                        View posting
                      </a>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground mt-2">
                    {job.lastOutreachSentAt ? (
                      <span className="flex items-center gap-1">
                        <Mail className="h-3 w-3" />
                        Sent to {job.lastOutreachTarget ?? "contact"} on {formatDate(job.lastOutreachSentAt)}
                      </span>
                    ) : null}
                    {job.outreachCount > 1 ? (
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {job.outreachCount} outreaches
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="shrink-0">
                  <Select
                    value={job.status}
                    onValueChange={(val) => handleStatusChange(job.id, val)}
                  >
                    <SelectTrigger className={cn("h-8 text-xs w-[130px] border-0", statusColor(job.status))}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="applied">Applied</SelectItem>
                      <SelectItem value="interviewing">Interviewing</SelectItem>
                      <SelectItem value="offer">Offer</SelectItem>
                      <SelectItem value="rejected">Rejected</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
