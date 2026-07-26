import { Link } from "react-router-dom";
import { useCsmOverview } from "@/hooks/useReports";
import { useGenerateAllWeeklyReports } from "@/hooks/useWeeklyReports";
import { useTodayQueue } from "@/hooks/useOutreach";
import { useSopToday } from "@/hooks/useSop";
import { useSession } from "@/lib/auth-client";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { ArrowUpRight, Users, Send, MessageSquare, Inbox, FileBarChart, Loader2, ListChecks } from "lucide-react";

export default function Overview() {
  const { data: session } = useSession();
  const { data: overview, isPending } = useCsmOverview();
  const { data: queue } = useTodayQueue();
  const { data: sop } = useSopToday();
  const generateAll = useGenerateAllWeeklyReports();

  const firstName = (session?.user.name ?? "").split(" ")[0] || "there";

  const handleGenerateAll = async () => {
    try {
      const res = await generateAll.mutateAsync();
      toast.success(
        `Weekly reports generated for ${res.generated} client${res.generated === 1 ? "" : "s"}` +
          (res.errors.length ? ` (${res.errors.length} failed)` : "")
      );
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="CSM console"
        title={`Good day, ${firstName}.`}
        subtitle="Your daily mission control - every client, every outreach, every reply."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleGenerateAll} disabled={generateAll.isPending}>
              {generateAll.isPending ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <FileBarChart className="mr-1 h-4 w-4" />
              )}
              Weekly reports
            </Button>
            <Button asChild>
              <Link to="/queue">
                Today's queue
                <ArrowUpRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </div>
        }
      />

      <div className="px-6 lg:px-10 py-8 space-y-8">
        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatTile
            label="Assigned clients"
            value={overview?.totalClients ?? 0}
            icon={Users}
            href="/clients"
          />
          <StatTile
            label="Outreaches sent · 7d"
            value={overview?.sentLast7 ?? 0}
            icon={Send}
            accent
          />
          <StatTile
            label="Replies · 7d"
            value={overview?.repliesLast7 ?? 0}
            icon={MessageSquare}
            sub={
              overview && overview.sentLast7 > 0
                ? `${Math.round((overview.repliesLast7 / overview.sentLast7) * 100)}% rate`
                : undefined
            }
          />
          <StatTile
            label="Queued now"
            value={overview?.queuedNow ?? 0}
            icon={Inbox}
            href="/queue"
          />
        </div>

        {/* Daily SOP widget */}
        {sop && sop.total > 0 ? (
          <Link to="/sop" className="block">
            <Card className="p-5 transition-all hover:border-primary/40">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <ListChecks className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium">Daily SOP</div>
                    <div className="text-xs text-muted-foreground">
                      {sop.doneCount} / {sop.total} complete today
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 text-muted-foreground shrink-0" />
              </div>
              <Progress value={sop.pct} className="h-1.5 mt-3" />
            </Card>
          </Link>
        ) : null}

        {/* Queue preview */}
        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl">Today's drafts</h2>
              <p className="text-xs text-muted-foreground mt-1">
                {queue?.queued.length ?? 0} queued · {queue?.sentToday ?? 0} sent today
              </p>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to="/queue">Open queue</Link>
            </Button>
          </div>
          <div className="divide-y divide-border">
            {(queue?.queued ?? []).slice(0, 6).map((o) => (
              <Link
                key={o.id}
                to={`/clients/${o.clientId}?tab=outreach`}
                className="flex items-center gap-4 px-5 py-3 hover:bg-secondary/30 transition-colors"
              >
                <ChannelChip channel={o.channel} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">
                    {o.client?.fullName} → {o.targetName}
                    {o.targetCompany ? (
                      <span className="text-muted-foreground"> · {o.targetCompany}</span>
                    ) : null}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {o.subject ?? o.message.slice(0, 80)}
                  </div>
                </div>
                {o.followUpNumber > 0 ? (
                  <Badge variant="outline" className="text-[10px]">
                    F/U #{o.followUpNumber}
                  </Badge>
                ) : null}
              </Link>
            ))}
            {!isPending && (queue?.queued.length ?? 0) === 0 ? (
              <div className="px-5 py-12 text-center text-sm text-muted-foreground">
                No drafts queued. Open a client to find new jobs and draft outreach.
              </div>
            ) : null}
          </div>
        </Card>

        {/* Clients list */}
        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <h2 className="font-display text-2xl">Your clients</h2>
            <Button variant="outline" size="sm" asChild>
              <Link to="/clients">View all</Link>
            </Button>
          </div>
          <div className="divide-y divide-border">
            {(overview?.clients ?? []).slice(0, 8).map((c) => (
              <Link
                key={c.id}
                to={`/clients/${c.id}`}
                className="flex items-center gap-4 px-5 py-3 hover:bg-secondary/30 transition-colors"
              >
                <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-semibold">
                  {c.fullName.slice(0, 1).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{c.fullName}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {c.currentRole ?? "-"}
                  </div>
                </div>
                <StatusBadge status={c.status} />
                <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            ))}
            {!isPending && (overview?.clients.length ?? 0) === 0 ? (
              <div className="px-5 py-12 text-center text-sm text-muted-foreground">
                No clients yet. Add one from the Clients page.
              </div>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}

function StatTile({
  label,
  value,
  icon: Icon,
  sub,
  href,
  accent,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  sub?: string;
  href?: string;
  accent?: boolean;
}) {
  const inner = (
    <Card
      className={`p-5 transition-all ${
        href ? "hover:border-primary/40 cursor-pointer" : ""
      } ${accent ? "border-primary/30 bg-primary/5" : ""}`}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-medium">
          {label}
        </div>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="flex items-baseline gap-2">
        <div className="font-display text-4xl">{value}</div>
        {sub ? <div className="text-xs text-muted-foreground">{sub}</div> : null}
      </div>
    </Card>
  );
  return href ? <Link to={href}>{inner}</Link> : inner;
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    active: "bg-primary/15 text-primary border-primary/30",
    onboarding: "bg-info/15 text-foreground border-border",
    paused: "bg-warning/15 border-border text-foreground",
    completed: "bg-secondary text-muted-foreground border-border",
  };
  return (
    <Badge variant="outline" className={`${map[status] ?? "border-border"} text-[10px]`}>
      {status}
    </Badge>
  );
}

function ChannelChip({ channel }: { channel: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    email: { label: "Email", cls: "bg-primary/15 text-primary border-primary/30" },
    linkedin_connect: {
      label: "LI connect",
      cls: "bg-info/15 text-foreground border-border",
    },
    linkedin_message: {
      label: "LI message",
      cls: "bg-info/15 text-foreground border-border",
    },
    whatsapp: { label: "WhatsApp", cls: "bg-success/15 text-foreground border-border" },
    referral_ask: { label: "Referral", cls: "bg-accent/15 text-accent border-accent/30" },
  };
  const meta = map[channel] ?? { label: channel, cls: "border-border" };
  return (
    <Badge variant="outline" className={`${meta.cls} text-[10px] shrink-0`}>
      {meta.label}
    </Badge>
  );
}
