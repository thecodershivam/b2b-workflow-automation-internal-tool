import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { useSharedLinkedinReport } from "@/hooks/useLinkedin";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2,
  Linkedin,
  Printer,
  Sparkles,
  Target,
  Quote,
  ArrowRight,
} from "lucide-react";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function LinkedinReportShare() {
  const { token } = useParams<{ token: string }>();
  const { data: report, isPending, error } = useSharedLinkedinReport(token);

  useEffect(() => {
    if (!token || !report) return;
    api
      .post(`/api/public/linkedin-report/${token}/view`, {})
      .catch(() => undefined);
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

  const { sections } = report;

  return (
    <div className="min-h-screen bg-background print-bg">
      <PrintStyles />

      {/* Top bar with brand + actions */}
      <div className="border-b border-border bg-white print:border-b-0">
        <div className="max-w-5xl mx-auto px-6 lg:px-10 py-4 flex items-center justify-between gap-4">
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
        <div className="max-w-5xl mx-auto px-6 lg:px-10 py-10 lg:py-14">
          <div className="text-[10px] uppercase tracking-[0.25em] text-primary font-semibold mb-3">
            LinkedIn profile rebuild
          </div>
          <h1 className="font-display text-4xl lg:text-5xl leading-[1.05] mb-3">
            {report.clientName}'s LinkedIn report
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl">
            A profile rewrite tailored to your target roles, calibrated to your seniority,
            written by your RecruitOps strategist.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
            <span>
              Published {fmtDate(report.publishedAt)}
            </span>
            {report.csmName ? (
              <span>
                Prepared by {report.csmName}
                {report.csmEmail ? <span className="ml-1.5 opacity-70">({report.csmEmail})</span> : null}
              </span>
            ) : null}
            <a
              href={report.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              <Linkedin className="h-3 w-3" />
              View live profile
            </a>
          </div>

          {report.overallScore != null ? (
            <div className="mt-8 flex items-end gap-6">
              <div>
                <div className="font-display text-6xl text-primary leading-none">
                  {report.overallScore}
                </div>
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1">
                  Current profile score / 100
                </div>
              </div>
              {report.targetRoles.length > 0 ? (
                <div className="flex-1 pb-1">
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
                    Target roles
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {report.targetRoles.map((r) => (
                      <span key={r} className="chip">{r}</span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 lg:px-10 py-10 lg:py-14 space-y-10">
        {/* Executive summary */}
        <section className="report-section">
          <SectionLabel icon={<Sparkles className="h-3 w-3" />}>Executive summary</SectionLabel>
          <Card className="p-6 lg:p-8 border-l-4 border-l-primary">
            <p className="text-lg leading-relaxed text-foreground">
              {report.executiveSummary}
            </p>
          </Card>
        </section>

        {/* Headline */}
        <SectionBlock
          label="Headline"
          icon={<Target className="h-3 w-3" />}
          section={sections.headline}
        />

        {/* About */}
        <SectionBlock
          label="About"
          icon={<Quote className="h-3 w-3" />}
          section={sections.about}
          aboutStyle
        />

        {/* Experience */}
        <SectionBlock
          label="Experience"
          icon={<ArrowRight className="h-3 w-3" />}
          section={sections.experience}
        />

        {/* Keyword strategy */}
        <section className="report-section">
          <SectionLabel icon={<Sparkles className="h-3 w-3" />}>Keyword strategy</SectionLabel>
          <Card className="p-6 lg:p-8">
            <p className="text-base leading-relaxed text-foreground mb-4">
              {report.keywordStrategy}
            </p>
            {report.keywordsAdded.length > 0 ? (
              <div>
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
                  Keywords added
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {report.keywordsAdded.map((k) => (
                    <span
                      key={k}
                      className="text-[12px] px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/25"
                    >
                      {k}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </Card>
        </section>

        {/* CTA */}
        <section className="no-print">
          <Card className="p-8 text-center bg-primary text-primary-foreground border-primary">
            <h3 className="font-display text-2xl mb-2">Ready to apply these changes?</h3>
            <p className="text-sm text-primary-foreground/80 max-w-xl mx-auto">
              Copy the recommended text above into your LinkedIn profile, or reply to your CSM
              and we will roll the changes in for you.
            </p>
          </Card>
        </section>
      </div>

      {/* Footer */}
      <div className="border-t border-border bg-white print:border-t-0">
        <div className="max-w-5xl mx-auto px-6 lg:px-10 py-6 flex items-center justify-between text-xs text-muted-foreground">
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

function SectionBlock({
  label,
  icon,
  section,
  aboutStyle,
}: {
  label: string;
  icon: React.ReactNode;
  section: {
    current: string;
    whyHurting: string;
    recommended: string;
    whyWorks: string;
  };
  aboutStyle?: boolean;
}) {
  return (
    <section className="report-section">
      <SectionLabel icon={icon}>{label}</SectionLabel>

      <h2 className="font-display text-3xl lg:text-4xl mb-5">
        Your {label.toLowerCase()}, rebuilt
      </h2>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card className="p-5 lg:p-6 bg-muted/40 border-dashed">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            On your profile today
          </div>
          <p className="text-sm leading-relaxed text-foreground/80 italic">
            "{section.current}"
          </p>
          <div className="mt-4 pt-4 border-t border-border">
            <div className="text-[10px] uppercase tracking-widest text-destructive mb-1.5 font-semibold">
              Why it's hurting you
            </div>
            <p className="text-sm leading-relaxed text-foreground">
              {section.whyHurting}
            </p>
          </div>
        </Card>

        <Card className="p-5 lg:p-6 border-primary/40 bg-primary/[0.03]">
          <div className="text-[10px] uppercase tracking-widest text-primary mb-2 font-semibold">
            Recommended rewrite
          </div>
          <div
            className={
              aboutStyle
                ? "text-sm leading-relaxed text-foreground whitespace-pre-wrap"
                : "text-sm leading-relaxed text-foreground whitespace-pre-wrap font-medium"
            }
          >
            {section.recommended}
          </div>
          <div className="mt-4 pt-4 border-t border-primary/20">
            <div className="text-[10px] uppercase tracking-widest text-primary mb-1.5 font-semibold flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" />
              Why it works
            </div>
            <p className="text-sm leading-relaxed text-foreground">
              {section.whyWorks}
            </p>
          </div>
        </Card>
      </div>
    </section>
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
        .report-section > h2 { break-after: avoid; page-break-after: avoid; }
        a { color: inherit !important; text-decoration: none !important; }
        .shadow, .shadow-sm, .shadow-md, .shadow-lg { box-shadow: none !important; }
      }
    `}</style>
  );
}
