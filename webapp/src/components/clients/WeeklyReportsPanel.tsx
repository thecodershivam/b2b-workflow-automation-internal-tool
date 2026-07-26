import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  FileBarChart,
  Loader2,
  Sparkles,
  Copy,
  Check,
  ExternalLink,
  Eye,
  Send,
  MessageSquare,
  Briefcase,
  CalendarRange,
} from "lucide-react";
import {
  useWeeklyReports,
  useGenerateWeeklyReport,
} from "@/hooks/useWeeklyReports";
import type { Client, WeeklyReport } from "@/types";

function fmtRange(startIso: string, endIso: string): string {
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  const s = new Date(startIso).toLocaleDateString("en-IN", opts);
  const e = new Date(endIso).toLocaleDateString("en-IN", { ...opts, year: "numeric" });
  return `${s} – ${e}`;
}

export function WeeklyReportsPanel({ client }: { client: Client }) {
  const { data: reports, isLoading } = useWeeklyReports(client.id);
  const generate = useGenerateWeeklyReport();

  const handleGenerate = async () => {
    try {
      await generate.mutateAsync({ clientId: client.id });
      toast.success("This week's report is ready");
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-3">
            <FileBarChart className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div>
              <div className="font-medium">Weekly reports</div>
              <div className="text-sm text-muted-foreground max-w-md">
                A client-facing recap of the week's outreach and results. Auto-generated every Monday
                for the previous week; you can also generate this week on demand.
              </div>
            </div>
          </div>
          <Button onClick={handleGenerate} disabled={generate.isPending} size="sm">
            {generate.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Generate this week
          </Button>
        </div>
      </Card>

      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading reports…
        </div>
      ) : !reports || reports.length === 0 ? (
        <Card className="p-10 text-center">
          <CalendarRange className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
          <div className="font-medium">No reports yet</div>
          <div className="text-sm text-muted-foreground mt-1">
            Generate this week's report, or wait for the Monday auto-run.
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => (
            <ReportRow key={report.id} report={report} />
          ))}
        </div>
      )}
    </div>
  );
}

function ReportRow({ report }: { report: WeeklyReport }) {
  const [copied, setCopied] = useState(false);
  const shareUrl = `${window.location.origin}/share/weekly/${report.shareToken}`;

  const highlights = (() => {
    try {
      return JSON.parse(report.highlights ?? "[]") as string[];
    } catch {
      return [];
    }
  })();

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      toast.success("Share link copied");
    } catch {
      toast.error("Could not copy link");
    }
  };

  const stats = [
    { icon: Send, label: "Sent", value: report.outreachSent },
    { icon: MessageSquare, label: "Replies", value: report.replies },
    { icon: Briefcase, label: "New roles", value: report.jobsAdded },
  ];

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-sm">{fmtRange(report.weekStart, report.weekEnd)}</span>
            {report.interviews > 0 ? (
              <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200 text-[10px]">
                {report.interviews} interview{report.interviews === 1 ? "" : "s"}
              </Badge>
            ) : null}
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Eye className="h-3 w-3" /> {report.viewCount}
            </span>
          </div>
          <div className="flex items-center gap-4 mt-2">
            {stats.map((s) => (
              <div key={s.label} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <s.icon className="h-3.5 w-3.5" />
                <span className="font-semibold text-foreground tabular-nums">{s.value}</span>
                {s.label}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button size="sm" variant="outline" className="h-8" onClick={copyLink}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy link"}
          </Button>
          <a href={shareUrl} target="_blank" rel="noreferrer">
            <Button size="sm" variant="ghost" className="h-8">
              <ExternalLink className="h-3.5 w-3.5" /> Open
            </Button>
          </a>
        </div>
      </div>

      <p className="text-sm text-muted-foreground mt-3 leading-relaxed">{report.summary}</p>

      {highlights.length > 0 ? (
        <ul className="mt-3 space-y-1">
          {highlights.slice(0, 4).map((h, i) => (
            <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
              <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <span>{h}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
