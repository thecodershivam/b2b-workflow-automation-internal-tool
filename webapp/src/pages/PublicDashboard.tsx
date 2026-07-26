import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { usePublicDashboard, type PublicDashboardOutreach } from "@/hooks/usePublicDashboard";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Send,
  MessageCircleReply,
  Clock,
  FileText,
  Linkedin,
  Briefcase,
  Trophy,
  Building2,
  ExternalLink,
  Info,
} from "lucide-react";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { ActivityBarChart } from "@/components/dashboard/ActivityBarChart";
import { OutreachDonut } from "@/components/dashboard/OutreachDonut";
import { FunnelCard } from "@/components/dashboard/FunnelCard";
import { ActivityFeedCard } from "@/components/dashboard/ActivityFeedCard";
import { OutreachTable } from "@/components/dashboard/OutreachTable";
import { JobsAppliedByDay } from "@/components/dashboard/JobsAppliedByDay";
import type {
  ActivityItem,
  ActivityPoint,
  DonutStats,
  FunnelRow,
} from "@/components/dashboard/types";

function fmtDate(d?: string | null) {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function buildSparkline(
  outreaches: { sentAt?: string | null }[],
  days = 14
): number[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const buckets: number[] = Array(days).fill(0);
  for (const o of outreaches) {
    if (!o.sentAt) continue;
    const d = new Date(o.sentAt);
    d.setHours(0, 0, 0, 0);
    const diff = Math.floor((today.getTime() - d.getTime()) / 86400000);
    if (diff >= 0 && diff < days) {
      buckets[days - 1 - diff] += 1;
    }
  }
  return buckets;
}

function buildActivityPoints(
  outreaches: PublicDashboardOutreach[],
  days = 14
): ActivityPoint[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const points: ActivityPoint[] = Array.from({ length: days }, (_, idx) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (days - 1 - idx));
    return {
      date: d.toISOString(),
      jobs: 0,
      emails: 0,
      replies: 0,
    };
  });
  const indexByKey = new Map(
    points.map((p, i) => [new Date(p.date).toISOString().slice(0, 10), i])
  );
  for (const o of outreaches) {
    const createdKey = new Date(o.createdAt).toISOString().slice(0, 10);
    const idxCreated = indexByKey.get(createdKey);
    if (idxCreated !== undefined) points[idxCreated].jobs += 1;
    if (o.sentAt) {
      const k = new Date(o.sentAt).toISOString().slice(0, 10);
      const i = indexByKey.get(k);
      if (i !== undefined) points[i].emails += 1;
    }
    if (o.repliedAt) {
      const k = new Date(o.repliedAt).toISOString().slice(0, 10);
      const i = indexByKey.get(k);
      if (i !== undefined) points[i].replies += 1;
    }
  }
  return points;
}

function buildActivityFeed(
  outreaches: PublicDashboardOutreach[]
): ActivityItem[] {
  const events: ActivityItem[] = [];
  for (const o of outreaches) {
    const who = o.targetCompany
      ? `${o.targetName} at ${o.targetCompany}`
      : o.targetName;
    if (o.repliedAt) {
      events.push({
        id: `${o.id}-reply`,
        type: "reply",
        text: `Reply from ${who}`,
        time: o.repliedAt,
      });
    }
    if (o.sentAt) {
      const type: ActivityItem["type"] =
        o.followUpNumber > 0 ? "followup" : "sent";
      const verb = o.followUpNumber > 0 ? `Follow-up #${o.followUpNumber} sent to` : "Sent to";
      events.push({
        id: `${o.id}-sent`,
        type,
        text: `${verb} ${who}`,
        time: o.sentAt,
      });
    }
  }
  events.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
  return events.slice(0, 20);
}

export default function PublicDashboard() {
  const { slug } = useParams<{ slug: string }>();
  const { data, isPending, error } = usePublicDashboard(slug);

  const derived = useMemo(() => {
    if (!data) return null;
    const { stats, outreaches } = data;

    const activityPoints = buildActivityPoints(outreaches, 14);
    const activityFeed = buildActivityFeed(outreaches);

    const drafted = outreaches.filter((o) => !o.sentAt).length;
    const funnel: FunnelRow[] = [
      { stage: "Drafted", count: drafted + stats.totalSent },
      { stage: "Sent", count: stats.totalSent },
      { stage: "Replied", count: stats.totalReplied },
      { stage: "Interviews", count: stats.interviewsCount },
    ];

    const donut: DonutStats = {
      emailsSent: stats.totalSent,
      emailsOpened: stats.totalReplied,
      replies: stats.totalReplied,
      openRate: stats.replyRate,
      replyRate: stats.replyRate,
    };

    return { activityPoints, activityFeed, funnel, donut };
  }, [data]);

  if (isPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-sm text-muted-foreground">Loading your dashboard…</div>
      </div>
    );
  }

  if (error || !data || !derived) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Card className="p-10 max-w-md text-center">
          <div className="font-display text-3xl mb-2">Dashboard not found</div>
          <p className="text-sm text-muted-foreground">
            This link may have expired. Check with your CSM for an updated link.
          </p>
        </Card>
      </div>
    );
  }

  const { client, stats, outreaches, cvVariants, linkedinAudit } = data;
  const { activityPoints, activityFeed, funnel, donut } = derived;

  const sentSpark = buildSparkline(outreaches, 14);
  const repliedSpark = buildSparkline(
    outreaches.filter((o) => o.repliedAt).map((o) => ({ sentAt: o.repliedAt })),
    14
  );
  const awaitingSpark = buildSparkline(
    outreaches.filter((o) => o.sentAt && !o.repliedAt),
    14
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-muted/30">
      <div className="border-b border-border bg-card/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-10 py-6 sm:py-8 lg:py-10">
          <div className="flex items-center justify-between gap-3 mb-6 flex-wrap">
            <div className="flex items-center gap-2">
              <img src="/logo.svg" alt="RecruitOps" className="h-7 w-7 rounded-lg" />
              <div className="text-sm font-semibold tracking-tight">RecruitOps</div>
            </div>
            <Badge variant="outline" className="text-[10px] capitalize border-emerald-200 bg-emerald-50 text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse" />
              {client.status} · Live
            </Badge>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5 lg:gap-6">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase tracking-[0.25em] text-primary font-semibold mb-2">
                Your live job-hunt dashboard
              </div>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-6xl leading-[1.05] mb-3">
                {client.fullName}
              </h1>
              <p className="text-sm text-muted-foreground max-w-2xl">
                Every outreach, reply, interview, and CV variant — updated in real
                time by your CSM.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                {client.currentRole ? (
                  <Badge variant="outline" className="text-[10px] sm:text-xs">
                    <Briefcase className="h-3 w-3 mr-1" />
                    {client.currentRole}
                    {client.currentCompany ? ` · ${client.currentCompany}` : ""}
                  </Badge>
                ) : null}
                {client.packageType ? (
                  <Badge variant="outline" className="text-[10px] sm:text-xs">{client.packageType}</Badge>
                ) : null}
                {client.startDate ? (
                  <span className="text-muted-foreground text-[10px] sm:text-xs">
                    Started {fmtDate(client.startDate)}
                    {client.endDate ? ` · Ends ${fmtDate(client.endDate)}` : ""}
                  </span>
                ) : null}
              </div>
            </div>

            {client.assignedCsm ? (
              <div className="flex items-center gap-3 p-3 sm:p-4 rounded-xl border border-border bg-card shadow-sm w-full lg:w-auto lg:min-w-[260px]">
                <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-primary/15 text-primary flex items-center justify-center text-sm font-semibold shrink-0">
                  {client.assignedCsm.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    Your CSM
                  </div>
                  <div className="text-sm font-medium truncate">{client.assignedCsm.name}</div>
                  <a
                    href={`mailto:${client.assignedCsm.email}`}
                    className="text-xs text-muted-foreground hover:text-primary transition-colors truncate block"
                  >
                    {client.assignedCsm.email}
                  </a>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-10 py-6 sm:py-8 lg:py-10 space-y-5 sm:space-y-6 lg:space-y-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 lg:gap-4">
          <KpiCard
            label="Outreaches sent"
            value={stats.totalSent}
            tone="blue"
            icon={Send}
            sparkline={sentSpark}
            trend={stats.totalSent > 0 ? "last 14 days" : undefined}
            trendDir="up"
          />
          <KpiCard
            label="Replies received"
            value={stats.totalReplied}
            tone="cyan"
            icon={MessageCircleReply}
            sparkline={repliedSpark}
            trend={stats.totalSent > 0 ? `${stats.replyRate}% reply rate` : undefined}
            trendDir="up"
          />
          <KpiCard
            label="Awaiting reply"
            value={stats.awaitingReply}
            tone="amber"
            icon={Clock}
            sparkline={awaitingSpark}
          />
          <KpiCard
            label="Interviews"
            value={stats.interviewsCount}
            tone="emerald"
            icon={Trophy}
            trend={stats.interviewsCount > 0 ? "milestones" : undefined}
            trendDir="up"
          />
        </div>

        <JobsAppliedByDay outreaches={outreaches} />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4 lg:gap-6">
          <div className="lg:col-span-2">
            <ActivityBarChart
              data={activityPoints}
              title="Day-wise activity"
              eyebrow="Outreach pipeline"
            />
          </div>
          <div>
            <OutreachDonut
              stats={donut}
              title="Reply breakdown"
              eyebrow="Email performance"
              centerLabel="Emails sent"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 lg:gap-6">
          <FunnelCard
            data={funnel}
            title="Pipeline funnel"
            eyebrow="Conversion"
            subtitle="From draft to interview, where each outreach stands"
          />
          <ActivityFeedCard
            items={activityFeed}
            title="Recent activity"
            eyebrow="Live feed"
          />
        </div>

        <OutreachTable outreaches={outreaches} />

        {(data.csvJobs?.length ?? 0) > 0 ? (
          <Card className="overflow-hidden">
            <div className="px-5 lg:px-6 py-4 lg:py-5 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-primary" />
                <h2 className="font-display text-xl lg:text-2xl">Jobs being pursued</h2>
              </div>
              <Badge variant="outline" className="text-[10px]">
                {data.csvJobs.length}
              </Badge>
            </div>
            <div className="px-5 py-3 bg-amber-50/50 border-b border-amber-200/50">
              <p className="text-xs text-amber-800 flex items-center gap-2">
                <Info className="h-3.5 w-3.5 shrink-0" />
                These are not final listings. Applications will be sent after CSM verification on best fit.
              </p>
            </div>
            <div className="divide-y divide-border">
              {data.csvJobs.map((job) => (
                <div key={job.id} className="px-4 sm:px-5 py-3 sm:py-4 flex items-center gap-3 sm:gap-4">
                  <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg border border-border bg-secondary/30 flex items-center justify-center shrink-0 overflow-hidden">
                    {job.companyLogo ? (
                      <img
                        src={job.companyLogo}
                        alt={job.company}
                        className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg object-contain"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <Building2 className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs sm:text-sm font-medium truncate">{job.jobTitle}</div>
                    <div className="text-[10px] sm:text-xs text-muted-foreground truncate">
                      {job.company}
                      {job.location ? ` · ${job.location}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {job.outreachSentCount ? (
                      <Badge variant="outline" className="text-[10px] border-green-600/40 bg-green-50 text-green-700 shrink-0 hidden sm:inline-flex">
                        <Send className="h-3 w-3 mr-1" />
                        Applied
                      </Badge>
                    ) : null}
                    {job.jobUrl ? (
                      <a
                        href={job.jobUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 text-xs text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span className="hidden sm:inline">View</span>
                      </a>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 lg:gap-6">
          <Card className="overflow-hidden">
            <div className="px-5 lg:px-6 py-4 lg:py-5 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                <h2 className="font-display text-xl lg:text-2xl">CV variants</h2>
              </div>
              <Badge variant="outline" className="text-[10px]">
                {cvVariants.length}
              </Badge>
            </div>
            {cvVariants.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-muted-foreground">
                Your CV studio variants will appear here.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {cvVariants.map((cv) => (
                  <div key={cv.id} className="px-5 py-4 flex items-center gap-4">
                    <div className="font-display text-2xl text-primary w-12 shrink-0 tabular-nums">
                      {cv.atsScore ?? "-"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{cv.variantName}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        For {cv.targetRole}
                      </div>
                    </div>
                    {typeof cv.atsScore === "number" ? (
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        ATS
                      </Badge>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="px-5 lg:px-6 py-4 lg:py-5 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Linkedin className="h-4 w-4 text-primary" />
                <h2 className="font-display text-xl lg:text-2xl">LinkedIn audit</h2>
              </div>
              {linkedinAudit?.overallScore != null ? (
                <Badge variant="outline" className="text-[10px]">
                  Score {linkedinAudit.overallScore}
                </Badge>
              ) : null}
            </div>
            {!linkedinAudit ? (
              <div className="px-5 py-10 text-center text-sm text-muted-foreground">
                LinkedIn rebuild will appear here once complete.
              </div>
            ) : (
              <div className="px-5 lg:px-6 py-5">
                <div className="flex items-center gap-4 mb-4">
                  <div className="font-display text-5xl text-primary leading-none tabular-nums">
                    {linkedinAudit.overallScore ?? "-"}
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                      Overall score
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Audited {fmtDate(linkedinAudit.createdAt)}
                    </div>
                  </div>
                </div>
                {linkedinAudit.newHeadline ? (
                  <div className="mt-3 p-3 rounded-lg bg-muted/50">
                    <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                      New headline
                    </div>
                    <div className="text-sm">{linkedinAudit.newHeadline}</div>
                  </div>
                ) : null}
              </div>
            )}
          </Card>
        </div>

        <footer className="flex flex-wrap items-center justify-center gap-1.5 py-6 sm:py-8 text-xs text-muted-foreground border-t border-border">
          <span>Powered by</span>
          <img src="/logo.svg" alt="" className="h-4 w-4 rounded-sm" />
          <span className="font-semibold text-foreground">RecruitOps</span>
          <span className="hidden sm:inline">·</span>
          <span className="w-full sm:w-auto text-center">Your CSM updates this live as the hunt progresses.</span>
        </footer>
      </div>
    </div>
  );
}
