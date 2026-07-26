import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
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
import { cn } from "@/lib/utils";
import { format, formatDistanceToNow } from "date-fns";
import {
  Loader2,
  CalendarClock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Users,
  User,
  Trash2,
} from "lucide-react";
import type { ScheduledCampaign } from "@/types";
import { useCancelCampaign, useDeleteCampaign } from "@/hooks/useCampaigns";
import { toast } from "sonner";

const STATUS_STYLES: Record<
  ScheduledCampaign["status"],
  { label: string; className: string }
> = {
  pending: {
    label: "Scheduled",
    className: "bg-amber-500/15 text-amber-700 border-amber-300/60",
  },
  running: {
    label: "Sending",
    className: "bg-emerald-500/15 text-emerald-700 border-emerald-300/60",
  },
  done: {
    label: "Done",
    className: "bg-emerald-500/10 text-emerald-700 border-emerald-200/60",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-muted text-muted-foreground border-border",
  },
  failed: {
    label: "Failed",
    className: "bg-destructive/15 text-destructive border-destructive/30",
  },
};

export function CampaignCard({ campaign }: { campaign: ScheduledCampaign }) {
  const cancel = useCancelCampaign();
  const del = useDeleteCampaign();

  const status = campaign.status;
  const isActive = status === "pending" || status === "running";
  const isTerminal = !isActive;
  const running = status === "running";

  const sendAt = new Date(campaign.sendAt);
  const total = campaign.total;
  const done = campaign.sent + campaign.failed;
  const pct = total > 0 ? (done / total) * 100 : 0;
  const style = STATUS_STYLES[status];

  const handleCancel = async () => {
    try {
      await cancel.mutateAsync(campaign.id);
      toast.success("Campaign cancelled");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel");
    }
  };

  const handleDelete = async () => {
    try {
      await del.mutateAsync(campaign.id);
      toast.success("Campaign deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete");
    }
  };

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium">{campaign.name}</span>
            <Badge variant="outline" className={cn("text-[10px]", style.className)}>
              {running ? (
                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
              ) : status === "done" ? (
                <CheckCircle2 className="h-3 w-3 mr-1" />
              ) : status === "failed" ? (
                <AlertCircle className="h-3 w-3 mr-1" />
              ) : status === "cancelled" ? (
                <XCircle className="h-3 w-3 mr-1" />
              ) : (
                <CalendarClock className="h-3 w-3 mr-1" />
              )}
              {style.label}
            </Badge>
          </div>

          <div className="mt-1.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            {campaign.scope === "client" ? (
              <>
                <User className="h-3.5 w-3.5 shrink-0" />
                <span>{campaign.clientName ?? "Client"}</span>
              </>
            ) : (
              <>
                <Users className="h-3.5 w-3.5 shrink-0" />
                <span>All clients</span>
              </>
            )}
          </div>

          <div className="mt-1 text-sm text-muted-foreground">
            <span title={format(sendAt, "PPpp")}>
              {format(sendAt, "MMM d, h:mm a")}
            </span>
            <span className="mx-1.5">·</span>
            <span>{formatDistanceToNow(sendAt, { addSuffix: true })}</span>
          </div>

          <div className="mt-1 text-xs text-muted-foreground">
            Every {campaign.intervalSeconds}s
            {campaign.jitterSeconds > 0
              ? ` (+0–${campaign.jitterSeconds}s jitter)`
              : ""}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isActive ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" disabled={cancel.isPending}>
                  Cancel
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Cancel this campaign?</AlertDialogTitle>
                  <AlertDialogDescription>
                    {running
                      ? "Sending will stop after the current email. Already-sent emails are not affected."
                      : "This scheduled send will not run."}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep it</AlertDialogCancel>
                  <AlertDialogAction onClick={handleCancel}>
                    Cancel campaign
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : null}

          {isTerminal ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground hover:text-destructive"
                  disabled={del.isPending}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete this campaign?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This permanently removes the record of "{campaign.name}".
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDelete}>
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : null}
        </div>
      </div>

      {running || status === "done" ? (
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
            <span>
              {campaign.sent} sent
              {campaign.failed > 0 ? ` · ${campaign.failed} failed` : ""}
            </span>
            <span className="tabular-nums">
              {done} / {total}
            </span>
          </div>
          <Progress value={pct} className="h-1.5" />
        </div>
      ) : (
        <div className="mt-3 text-sm text-muted-foreground">
          {total > 0
            ? `${campaign.sent} of ${total} sent${campaign.failed > 0 ? ` · ${campaign.failed} failed` : ""}`
            : "No emails were queued at send time."}
        </div>
      )}

      {status === "failed" && campaign.error ? (
        <div className="mt-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          {campaign.error}
        </div>
      ) : null}
    </Card>
  );
}
