import { useState, useEffect } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Zap,
  Loader2,
  Users,
  Mail,
  Search,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  useDailyOpsToday,
  useRunDailyOps,
  useRunAllDailyOps,
  useDailyOpsStatus,
} from "@/hooks/useDailyOps";
import type { DailyOpsClientStats } from "@/types";

export default function DailyOps() {
  const { data: clients, isLoading } = useDailyOpsToday();
  const runAll = useRunAllDailyOps();
  const [runIdMap, setRunIdMap] = useState<Map<string, string>>(new Map());

  const handleRunAll = () => {
    runAll.mutate(undefined, {
      onSuccess: (result) => {
        const newMap = new Map<string, string>();
        result.runs.forEach((r) => newMap.set(r.clientId, r.runId));
        setRunIdMap(newMap);
        toast.success(`Started pipeline for ${result.runs.length} clients`);
      },
      onError: (err) => {
        toast.error(err.message || "Failed to run all clients");
      },
    });
  };

  const totalQueued = clients?.reduce((s, c) => s + c.outreachQueuedToday, 0) ?? 0;
  const totalSent = clients?.reduce((s, c) => s + c.outreachSentToday, 0) ?? 0;
  const atTarget = clients?.filter((c) => c.outreachQueuedToday >= c.target).length ?? 0;
  const activeClients = clients?.length ?? 0;

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        eyebrow="Mission Control"
        title="Daily Operations"
        subtitle="Scan jobs, find emails, and queue outreach for all clients."
        actions={
          <Button
            onClick={handleRunAll}
            disabled={runAll.isPending}
            size="sm"
          >
            {runAll.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Zap className="h-4 w-4 mr-2" />
            )}
            Run All Clients
          </Button>
        }
      />

      <div className="px-6 lg:px-10 py-6 space-y-6">
        {/* Summary stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <SummaryCard label="Active Clients" value={activeClients} icon={Users} />
          <SummaryCard label="Queued Today" value={totalQueued} icon={Mail} />
          <SummaryCard label="Sent Today" value={totalSent} icon={Search} />
          <SummaryCard label="At Target" value={atTarget} icon={CheckCircle2} />
        </div>

        {/* Client cards */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="p-5 animate-pulse">
                <div className="h-10 bg-muted rounded mb-4" />
                <div className="h-2 bg-muted rounded mb-3" />
                <div className="h-8 bg-muted rounded" />
              </Card>
            ))}
          </div>
        ) : !clients || clients.length === 0 ? (
          <Card className="p-12 text-center">
            <Users className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
            <p className="text-sm text-muted-foreground">
              No clients found. Add clients to start daily operations.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {clients.map((stats) => (
              <ClientOpsCard
                key={stats.clientId}
                stats={stats}
                externalRunId={runIdMap.get(stats.clientId) ?? null}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Summary card                                                       */
/* ------------------------------------------------------------------ */

function SummaryCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card className="px-5 py-4 flex items-center gap-4">
      <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div>
        <div className="text-2xl font-semibold leading-none">{value}</div>
        <div className="text-xs text-muted-foreground mt-1">{label}</div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/*  Client ops card                                                    */
/* ------------------------------------------------------------------ */

function ClientOpsCard({
  stats,
  externalRunId,
}: {
  stats: DailyOpsClientStats;
  externalRunId: string | null;
}) {
  const [localRunId, setLocalRunId] = useState<string | null>(null);
  const runId = localRunId ?? externalRunId;
  const { data: runStatus } = useDailyOpsStatus(runId);
  const runMutation = useRunDailyOps();

  // Sync external run id
  useEffect(() => {
    if (externalRunId) {
      setLocalRunId(null);
    }
  }, [externalRunId]);

  const isRunning =
    runStatus?.status === "scanning" ||
    runStatus?.status === "enriching" ||
    runStatus?.status === "queueing";

  const handleRun = () => {
    runMutation.mutate(stats.clientId, {
      onSuccess: (result) => {
        setLocalRunId(result.runId);
        toast.success(`Pipeline started for ${stats.clientName}`);
      },
      onError: (err) => {
        toast.error(err.message || "Failed to start pipeline");
      },
    });
  };

  const pct = stats.target > 0 ? Math.min((stats.outreachQueuedToday / stats.target) * 100, 100) : 0;

  const barColor =
    stats.outreachQueuedToday >= 20
      ? "bg-emerald-500"
      : stats.outreachQueuedToday > 0
        ? "bg-primary"
        : "bg-muted";

  const currentStatus = runStatus?.status ?? stats.lastRunStatus;

  return (
    <Card
      className={cn(
        "p-5 transition-shadow",
        isRunning && "ring-1 ring-primary/30 shadow-md"
      )}
    >
      {/* Header: avatar + name + role */}
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-full bg-primary/15 text-primary flex items-center justify-center text-sm font-semibold shrink-0">
            {stats.clientName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-medium truncate">{stats.clientName}</div>
            {stats.clientRole ? (
              <div className="text-xs text-muted-foreground truncate">
                {stats.clientRole}
              </div>
            ) : null}
          </div>
        </div>
        <StatusBadge status={currentStatus} step={runStatus?.step} />
      </div>

      {/* Progress bar */}
      <div className="mb-3">
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="text-muted-foreground">
            {stats.outreachQueuedToday} / {stats.target} queued
          </span>
          <span className="text-muted-foreground">{Math.round(pct)}%</span>
        </div>
        <div className="h-2 rounded-full bg-muted overflow-hidden">
          <div
            className={cn("h-full rounded-full transition-all duration-500", barColor)}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Stats row */}
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-4">
        <span>{stats.jobsScannedToday} scanned</span>
        <span className="text-border">&middot;</span>
        <span>{stats.outreachQueuedToday} emails</span>
        <span className="text-border">&middot;</span>
        <span>{stats.outreachSentToday} sent</span>
      </div>

      {/* Running step text */}
      {isRunning && runStatus ? (
        <div className="flex items-center gap-2 text-xs text-primary mb-3">
          <Loader2 className="h-3 w-3 animate-spin shrink-0" />
          <span className="truncate">{runStatus.step}</span>
          {runStatus.progress.total > 0 ? (
            <span className="text-muted-foreground shrink-0">
              ({runStatus.progress.current}/{runStatus.progress.total})
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Run button */}
      <Button
        variant="outline"
        size="sm"
        className="w-full"
        onClick={handleRun}
        disabled={isRunning || runMutation.isPending}
      >
        {isRunning || runMutation.isPending ? (
          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
        ) : (
          <Zap className="h-4 w-4 mr-2" />
        )}
        Run Pipeline
      </Button>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/*  Status badge                                                       */
/* ------------------------------------------------------------------ */

function StatusBadge({
  status,
  step,
}: {
  status: string | null | undefined;
  step?: string;
}) {
  if (!status) {
    return <Badge variant="outline">Ready</Badge>;
  }

  switch (status) {
    case "scanning":
    case "enriching":
    case "queueing":
      return (
        <Badge className="bg-blue-500/15 text-blue-600 border-blue-200 hover:bg-blue-500/20">
          {step ?? status}
        </Badge>
      );
    case "done":
      return (
        <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-200 hover:bg-emerald-500/20">
          <CheckCircle2 className="h-3 w-3 mr-1" />
          Complete
        </Badge>
      );
    case "failed":
      return (
        <Badge variant="destructive">
          <AlertCircle className="h-3 w-3 mr-1" />
          Failed
        </Badge>
      );
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}
