import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Mail,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Inbox,
  ChevronDown,
  Briefcase,
} from "lucide-react";
import {
  useReplies,
  useScanReplies,
  useReplyScanStatus,
  useUpdateReply,
} from "@/hooks/useReplies";
import type { Outreach, ReplyCategory } from "@/types";

/* ------------------------------------------------------------------ */
/*  Category config                                                    */
/* ------------------------------------------------------------------ */

const CATEGORY_META: Record<
  ReplyCategory,
  { label: string; badge: string }
> = {
  interested: {
    label: "Interested",
    badge:
      "bg-emerald-500/15 text-emerald-600 border-emerald-200 hover:bg-emerald-500/20",
  },
  not_now: {
    label: "Not now",
    badge: "bg-amber-500/15 text-amber-600 border-amber-200 hover:bg-amber-500/20",
  },
  not_interested: {
    label: "Not interested",
    badge: "bg-rose-500/15 text-rose-600 border-rose-200 hover:bg-rose-500/20",
  },
  auto_reply: {
    label: "Auto-reply",
    badge: "bg-slate-500/15 text-slate-600 border-slate-200 hover:bg-slate-500/20",
  },
  unclear: {
    label: "Unclear",
    badge: "bg-gray-400/15 text-gray-600 border-gray-200 hover:bg-gray-400/20",
  },
};

const FILTER_TABS: Array<{ label: string; value: string }> = [
  { label: "All", value: "all" },
  { label: "Interested", value: "interested" },
  { label: "Not now", value: "not_now" },
  { label: "Not interested", value: "not_interested" },
  { label: "Unclear", value: "unclear" },
  { label: "Auto-reply", value: "auto_reply" },
];

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

export default function Replies() {
  const queryClient = useQueryClient();
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [includeHandled, setIncludeHandled] = useState(false);
  const [scanId, setScanId] = useState<string | null>(null);

  const { data: replies, isLoading } = useReplies({
    includeHandled,
    category: categoryFilter === "all" ? undefined : categoryFilter,
  });

  const scanReplies = useScanReplies();

  const handleScan = () => {
    scanReplies.mutate(
      { scope: "all" },
      {
        onSuccess: (res) => {
          setScanId(res.scanId);
          toast.success("Scanning your inboxes for replies…");
        },
        onError: (err) => {
          toast.error(err.message || "Failed to start scan");
        },
      }
    );
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        eyebrow="Inbox"
        title="Replies"
        subtitle="Replies detected from your outreach — triage and action them."
        actions={
          <Button onClick={handleScan} disabled={scanReplies.isPending} size="sm">
            {scanReplies.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Mail className="h-4 w-4 mr-2" />
            )}
            Check for replies
          </Button>
        }
      />

      <div className="px-6 lg:px-10 py-6 space-y-6">
        {scanId ? (
          <ScanPanel
            scanId={scanId}
            onDismiss={() => setScanId(null)}
            onComplete={() => {
              queryClient.invalidateQueries({ queryKey: ["replies"] });
              queryClient.invalidateQueries({ queryKey: ["replies-count"] });
            }}
          />
        ) : null}

        {/* Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex flex-wrap gap-1.5">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.value}
                onClick={() => setCategoryFilter(tab.value)}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-medium transition-colors border",
                  categoryFilter === tab.value
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-transparent text-muted-foreground border-border hover:text-foreground hover:bg-muted/50"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Switch
              id="show-handled"
              checked={includeHandled}
              onCheckedChange={setIncludeHandled}
            />
            <Label htmlFor="show-handled" className="text-xs text-muted-foreground cursor-pointer">
              Show handled
            </Label>
          </div>
        </div>

        {/* List */}
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="p-5 animate-pulse">
                <div className="h-4 w-1/3 bg-muted rounded mb-3" />
                <div className="h-3 w-full bg-muted rounded mb-2" />
                <div className="h-3 w-2/3 bg-muted rounded" />
              </Card>
            ))}
          </div>
        ) : !replies || replies.length === 0 ? (
          <Card className="p-12 text-center">
            <Inbox className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
            <p className="text-sm font-medium">No replies yet</p>
            <p className="text-sm text-muted-foreground mt-1">
              Send some outreach, then check for replies.
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {replies.map((reply) => (
              <ReplyCard key={reply.id} reply={reply} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Scan progress panel                                                */
/* ------------------------------------------------------------------ */

function ScanPanel({
  scanId,
  onDismiss,
  onComplete,
}: {
  scanId: string;
  onDismiss: () => void;
  onComplete: () => void;
}) {
  const { data: status } = useReplyScanStatus(scanId);
  const [completedHandled, setCompletedHandled] = useState(false);

  // Fire completion side-effect once, when the scan reaches a terminal state.
  useEffect(() => {
    if (!status) return;
    const terminal = status.status === "done" || status.status === "failed";
    if (terminal && !completedHandled) {
      setCompletedHandled(true);
      onComplete();
    }
  }, [status, completedHandled, onComplete]);

  if (!status) {
    return (
      <Card className="p-5 flex items-center gap-3">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span className="text-sm text-muted-foreground">Starting scan…</span>
      </Card>
    );
  }

  const isTerminal = status.status === "done" || status.status === "failed";

  const pct =
    status.accountsTotal > 0
      ? Math.round((status.accountsScanned / status.accountsTotal) * 100)
      : 0;

  return (
    <Card
      className={cn(
        "p-5",
        status.status === "running" && "ring-1 ring-primary/30 shadow-md"
      )}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {status.status === "running" ? (
            <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
          ) : status.status === "done" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 text-destructive shrink-0" />
          )}
          <div className="min-w-0">
            {status.status === "running" ? (
              <div className="text-sm font-medium truncate">
                Scanning {status.current ?? "inboxes"}…
              </div>
            ) : status.status === "done" ? (
              <div className="text-sm font-medium">
                Found {status.repliesFound} new {status.repliesFound === 1 ? "reply" : "replies"}
              </div>
            ) : (
              <div className="text-sm font-medium">Scan failed</div>
            )}
            <div className="text-xs text-muted-foreground mt-0.5">
              {status.accountsScanned} / {status.accountsTotal} accounts scanned
            </div>
          </div>
        </div>
        {isTerminal ? (
          <Button variant="ghost" size="sm" onClick={onDismiss}>
            Dismiss
          </Button>
        ) : null}
      </div>

      <Progress value={pct} className="h-2" />

      {/* Category summary on completion */}
      {status.status === "done" && Object.keys(status.byCategory).length > 0 ? (
        <div className="flex flex-wrap gap-1.5 mt-3">
          {Object.entries(status.byCategory).map(([cat, n]) => {
            const meta = CATEGORY_META[cat as ReplyCategory];
            return (
              <Badge
                key={cat}
                variant="outline"
                className={cn("font-normal", meta?.badge)}
              >
                {meta?.label ?? cat}: {n}
              </Badge>
            );
          })}
        </div>
      ) : null}

      {/* Errors */}
      {status.errors.length > 0 ? (
        <Collapsible className="mt-3">
          <CollapsibleTrigger className="flex items-center gap-1.5 text-xs text-destructive hover:underline">
            <ChevronDown className="h-3 w-3" />
            {status.errors.length} {status.errors.length === 1 ? "error" : "errors"}
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 space-y-1">
            {status.errors.map((err, i) => (
              <div
                key={i}
                className="text-xs text-muted-foreground bg-muted/50 rounded px-2 py-1"
              >
                {err}
              </div>
            ))}
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/*  Reply card                                                         */
/* ------------------------------------------------------------------ */

function ReplyCard({ reply }: { reply: Outreach }) {
  const updateReply = useUpdateReply();
  const handled = reply.replyHandled === true;
  const category = (reply.replyCategory ?? "unclear") as ReplyCategory;
  const meta = CATEGORY_META[category];

  const repliedLabel = reply.repliedAt
    ? formatDistanceToNow(new Date(reply.repliedAt), { addSuffix: true })
    : null;

  const handleReclassify = (value: string) => {
    updateReply.mutate(
      { id: reply.id, replyCategory: value as ReplyCategory },
      {
        onSuccess: () => toast.success("Reply re-classified"),
        onError: (err) => toast.error(err.message || "Failed to update"),
      }
    );
  };

  const handleMarkHandled = () => {
    updateReply.mutate(
      { id: reply.id, replyHandled: true },
      {
        onSuccess: () => toast.success("Marked as handled"),
        onError: (err) => toast.error(err.message || "Failed to update"),
      }
    );
  };

  return (
    <Card className={cn("p-5", handled && "opacity-60")}>
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium">{reply.targetName}</span>
            {reply.targetTitle ? (
              <span className="text-xs text-muted-foreground">{reply.targetTitle}</span>
            ) : null}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {reply.targetCompany ? <span>{reply.targetCompany}</span> : null}
            {reply.targetCompany && reply.client ? (
              <span className="text-border"> &middot; </span>
            ) : null}
            {reply.client ? <span>for {reply.client.fullName}</span> : null}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {handled ? (
            <Badge variant="outline" className="bg-muted text-muted-foreground font-normal">
              <CheckCircle2 className="h-3 w-3 mr-1" />
              Handled
            </Badge>
          ) : null}
          <Badge variant="outline" className={cn("font-normal", meta?.badge)}>
            {meta?.label ?? category}
          </Badge>
        </div>
      </div>

      {/* Snippet */}
      {reply.replySnippet ? (
        <p className="text-sm text-muted-foreground line-clamp-3 mb-3">
          {reply.replySnippet}
        </p>
      ) : null}

      {/* Meta row */}
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-4 flex-wrap">
        {repliedLabel ? <span>{repliedLabel}</span> : null}
        {repliedLabel && reply.jobMatch ? (
          <span className="text-border">&middot;</span>
        ) : null}
        {reply.jobMatch ? (
          <span className="flex items-center gap-1">
            <Briefcase className="h-3 w-3" />
            {reply.jobMatch.jobTitle} · {reply.jobMatch.company}
          </span>
        ) : null}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 flex-wrap">
        <Select
          value={category}
          onValueChange={handleReclassify}
          disabled={updateReply.isPending}
        >
          <SelectTrigger className="h-8 w-[150px] text-xs">
            <SelectValue placeholder="Re-classify" />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(CATEGORY_META) as ReplyCategory[]).map((cat) => (
              <SelectItem key={cat} value={cat} className="text-xs">
                {CATEGORY_META[cat].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {!handled ? (
          <Button
            variant="outline"
            size="sm"
            className="h-8"
            onClick={handleMarkHandled}
            disabled={updateReply.isPending}
          >
            {updateReply.isPending ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
            )}
            Mark handled
          </Button>
        ) : null}

        {reply.client ? (
          <Button variant="ghost" size="sm" className="h-8 ml-auto" asChild>
            <Link to={`/clients/${reply.client.id}?tab=outreach`}>
              Open client
              <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
            </Link>
          </Button>
        ) : null}
      </div>
    </Card>
  );
}
