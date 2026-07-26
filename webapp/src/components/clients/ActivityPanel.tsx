import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useClientOverview } from "@/hooks/useClients";
import { useReports, useGenerateReport } from "@/hooks/useReports";
import type { Activity } from "@/types";
import { toast } from "sonner";
import { formatDistanceToNow, format } from "date-fns";
import { Sparkles, FileText, Send, Briefcase, MessageSquare, User as UserIcon, Linkedin } from "lucide-react";

export function ActivityPanel({ clientId }: { clientId: string }) {
  const { data: overview } = useClientOverview(clientId);
  const { data: reports } = useReports(clientId);
  const genReport = useGenerateReport();

  const handleGenerate = async () => {
    try {
      await genReport.mutateAsync(clientId);
      toast.success("Today's report generated");
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="grid lg:grid-cols-3 gap-5">
      {/* Stats */}
      <Card className="p-5 lg:col-span-1">
        <h3 className="font-display text-2xl mb-4">Pipeline</h3>
        <div className="space-y-3">
          <StatRow
            label="Total outreaches"
            value={overview?.totalOutreaches ?? 0}
          />
          <StatRow label="Jobs in pipeline" value={overview?.totalJobs ?? 0} />

          {(overview?.outreachByStatus ?? []).length > 0 ? (
            <div className="pt-4 border-t border-border space-y-1.5">
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1.5">
                By status
              </div>
              {(overview?.outreachByStatus ?? []).map((o) => (
                <div key={o.status} className="flex justify-between text-sm">
                  <span className="capitalize text-muted-foreground">
                    {o.status.replace("_", " ")}
                  </span>
                  <span className="font-mono">{o.count}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </Card>

      {/* Activities */}
      <Card className="p-5 lg:col-span-2">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-2xl">Recent activity</h3>
          <Button size="sm" variant="outline" onClick={handleGenerate} disabled={genReport.isPending}>
            <Sparkles className="h-3.5 w-3.5 mr-1.5" />
            {genReport.isPending ? "Generating…" : "Generate today's report"}
          </Button>
        </div>

        {reports && reports.length > 0 ? (
          <div className="rounded-lg bg-secondary/20 border border-border p-4 mb-4">
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
              Latest report · {format(new Date(reports[0].date), "PPP")}
            </div>
            <p className="text-sm leading-relaxed mb-2">{reports[0].summary}</p>
            <div className="flex gap-4 text-xs text-muted-foreground">
              <span>{reports[0].outreachCount} sent</span>
              <span>{reports[0].repliesCount} replies</span>
              <span>{reports[0].jobsAddedCount} jobs added</span>
              <span>{reports[0].followUpsCount} follow-ups</span>
            </div>
          </div>
        ) : null}

        <div className="space-y-1">
          {(overview?.recentActivities ?? []).map((a) => (
            <ActivityRow key={a.id} activity={a} />
          ))}
          {(overview?.recentActivities ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              No activity yet.
            </p>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between items-baseline">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="font-display text-3xl">{value}</span>
    </div>
  );
}

function ActivityRow({ activity }: { activity: Activity }) {
  return (
    <div className="flex items-start gap-3 py-2 border-b border-border last:border-b-0">
      <ActivityIcon type={activity.type} />
      <div className="flex-1 min-w-0">
        <div className="text-sm">{activity.title}</div>
        {activity.description ? (
          <p className="text-xs text-muted-foreground mt-0.5">{activity.description}</p>
        ) : null}
      </div>
      <div className="text-[10px] text-muted-foreground shrink-0">
        {formatDistanceToNow(new Date(activity.createdAt), { addSuffix: true })}
      </div>
    </div>
  );
}

function ActivityIcon({ type }: { type: string }) {
  const cls = "h-7 w-7 rounded-full flex items-center justify-center shrink-0 mt-0.5";
  if (type === "outreach_sent") {
    return (
      <div className={`${cls} bg-primary/15 text-primary`}>
        <Send className="h-3 w-3" />
      </div>
    );
  }
  if (type === "reply_received") {
    return (
      <div className={`${cls} bg-accent/15 text-accent`}>
        <MessageSquare className="h-3 w-3" />
      </div>
    );
  }
  if (type === "jobs_found" || type === "job_added") {
    return (
      <div className={`${cls} bg-info/15`}>
        <Briefcase className="h-3 w-3" />
      </div>
    );
  }
  if (type === "cv_generated") {
    return (
      <div className={`${cls} bg-warning/15`}>
        <FileText className="h-3 w-3" />
      </div>
    );
  }
  if (type === "linkedin_audit") {
    return (
      <div className={`${cls} bg-info/15`}>
        <Linkedin className="h-3 w-3" />
      </div>
    );
  }
  return (
    <div className={`${cls} bg-secondary text-foreground`}>
      <UserIcon className="h-3 w-3" />
    </div>
  );
}
