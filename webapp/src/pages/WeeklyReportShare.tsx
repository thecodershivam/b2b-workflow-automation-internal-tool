import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { useSharedWeeklyReport } from "@/hooks/useWeeklyReports";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Printer,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Send,
  MessageSquare,
  Briefcase,
  CalendarCheck,
  Users,
} from "lucide-react";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function fmtRange(startIso: string, endIso: string) {
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  const s = new Date(startIso).toLocaleDateString("en-IN", opts);
  const e = new Date(endIso).toLocaleDateString("en-IN", { ...opts, year: "numeric" });
  return `${s} to ${e}`;
}

export default function WeeklyReportShare() {
  const { token } = useParams<{ token: string }>();
  const { data: report, isPending, error } = useSharedWeeklyReport(token);

  useEffect(() => {
    if (!token || !report) return;
    api.post(`/api/public/weekly-report/${token}/view`, {}).catch(() => undefined);
  }, [token, report]);

  if (isPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-sm text-muted-foreground">Loading your report…</div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-6">
        <Card className="p-10 max-w-md text-center">
          <div className="font-display text-3xl mb-2">Report not found</div>
          <p className="text-sm text-muted-foreground">
            This share link may have expired. Ask your RecruitOps CSM for a fresh link.
          </p>
        </Card>
      </div>
    );
  }

  const stats = [
    { icon: Send, label: "Outreach sent", value: report.outreachSent },
    { icon: MessageSquare, label: "Replies", value: report.replies },
    { icon: Briefcase, label: "New roles", value: report.jobsAdded },
    { icon: Users, label: "Interviews / offers", value: report.interviews },
  ];

  return (
    <div className="min-h-screen bg-background print-bg">
      <PrintStyles />

      {/* Top bar */}
      <div className="border-b border-border bg-white print:border-b-0">
        <div className="max-w-4xl mx-auto px-6 lg:px-10 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img src="/logo.svg" alt="RecruitOps" className="h-7 w-auto" />
            <span className="font-display text-lg leading-none mt-0.5">RecruitOps</span>
          </div>
          <div className="flex items-center gap-2 no-print">
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5 mr-1.5" />
              Save as PDF
            </Button>
          </div>
        </div>
      </div>

      {/* Hero */}
      <div className="border-b border-border grid-bg">
        <div className="max-w-4xl mx-auto px-6 lg:px-10 py-10 lg:py-14">
          <div className="text-[10px] uppercase tracking-[0.25em] text-primary font-semibold mb-3 flex items-center gap-1.5">
            <CalendarCheck className="h-3 w-3" />
            Weekly progress report
          </div>
          <h1 className="font-display text-4xl lg:text-5xl leading-[1.05] mb-3">
            {report.clientName}'s week
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl">
            {fmtRange(report.weekStart, report.weekEnd)}
            {report.clientCurrentRole ? ` · ${report.clientCurrentRole}` : ""}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
            <span>Published {fmtDate(report.publishedAt)}</span>
            {report.csmName ? (
              <span>
                Prepared by {report.csmName}
                {report.csmEmail ? <span className="ml-1.5 opacity-70">({report.csmEmail})</span> : null}
              </span>
            ) : null}
          </div>

          {/* Stat row */}
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {stats.map((s) => (
              <div key={s.label} className="rounded-xl border border-border bg-white p-4">
                <s.icon className="h-4 w-4 text-primary mb-2" />
                <div className="font-display text-3xl leading-none tabular-nums">{s.value}</div>
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1.5">
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 lg:px-10 py-10 lg:py-14 space-y-10">
        {/* Summary */}
        <section className="report-section">
          <SectionLabel icon={<Sparkles className="h-3 w-3" />}>This week's summary</SectionLabel>
          <Card className="p-6 lg:p-8 border-l-4 border-l-primary">
            <p className="text-lg leading-relaxed text-foreground">{report.summary}</p>
          </Card>
        </section>

        {/* Highlights */}
        {report.highlights.length > 0 ? (
          <section className="report-section">
            <SectionLabel icon={<CheckCircle2 className="h-3 w-3" />}>Highlights</SectionLabel>
            <Card className="p-6 lg:p-8">
              <ul className="space-y-3">
                {report.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span className="text-base leading-relaxed text-foreground">{h}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        ) : null}

        {/* Next week */}
        {report.nextWeek.length > 0 ? (
          <section className="report-section">
            <SectionLabel icon={<ArrowRight className="h-3 w-3" />}>Planned for next week</SectionLabel>
            <Card className="p-6 lg:p-8 border-primary/40 bg-primary/[0.03]">
              <ul className="space-y-3">
                {report.nextWeek.map((n, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <ArrowRight className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span className="text-base leading-relaxed text-foreground">{n}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        ) : null}
      </div>

      {/* Footer */}
      <div className="border-t border-border bg-white print:border-t-0">
        <div className="max-w-4xl mx-auto px-6 lg:px-10 py-6 flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <img src="/logo.svg" alt="" className="h-4 w-auto opacity-60" />
            <span>RecruitOps, premium career strategy</span>
          </div>
          <span>Confidential, prepared for {report.clientName}</span>
        </div>
      </div>
    </div>
  );
}

function SectionLabel({
  children,
  icon,
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-1.5 mb-3 text-[10px] uppercase tracking-[0.25em] text-primary font-semibold">
      {icon}
      <span>{children}</span>
    </div>
  );
}

function PrintStyles() {
  return (
    <style>{`
      @media print {
        @page { margin: 14mm 12mm; size: A4; }
        .no-print { display: none !important; }
        body { background: white !important; }
        .print-bg { background: white !important; }
        .grid-bg { background: white !important; }
        .report-section { break-inside: avoid; page-break-inside: avoid; }
        a { color: inherit !important; text-decoration: none !important; }
        .shadow, .shadow-sm, .shadow-md, .shadow-lg { box-shadow: none !important; }
      }
    `}</style>
  );
}
