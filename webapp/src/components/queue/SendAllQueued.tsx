import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useStartSendBatch,
  useSendBatchStatus,
  useCancelSendBatch,
} from "@/hooks/useSendBatch";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ApiError } from "@/lib/api";
import {
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  Clock,
} from "lucide-react";
import { toast } from "sonner";

const LS_INTERVAL = "sendBatch.interval";
const LS_JITTER = "sendBatch.jitter";

function clampNum(v: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function readStored(key: string, fallback: number): number {
  const raw = localStorage.getItem(key);
  if (raw == null) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

// ---------------- Dialog ----------------

interface SendAllDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  emailQueuedCount: number;
  onStarted: (batchId: string) => void;
}

export function SendAllDialog({
  open,
  onOpenChange,
  emailQueuedCount,
  onStarted,
}: SendAllDialogProps) {
  const [interval, setInterval] = useState(90);
  const [jitter, setJitter] = useState(20);
  const start = useStartSendBatch();

  // Load persisted defaults whenever the dialog opens.
  useEffect(() => {
    if (open) {
      setInterval(clampNum(readStored(LS_INTERVAL, 90), 10, 900, 90));
      setJitter(clampNum(readStored(LS_JITTER, 20), 0, 180, 20));
    }
  }, [open]);

  const estMin = Math.round((emailQueuedCount * (interval + jitter / 2)) / 60);

  const handleStart = async () => {
    const safeInterval = clampNum(interval, 10, 900, 90);
    const safeJitter = clampNum(jitter, 0, 180, 20);
    localStorage.setItem(LS_INTERVAL, String(safeInterval));
    localStorage.setItem(LS_JITTER, String(safeJitter));
    try {
      const res = await start.mutateAsync({
        scope: "all",
        intervalSeconds: safeInterval,
        jitterSeconds: safeJitter,
      });
      onStarted(res.batchId);
      onOpenChange(false);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Could not start sending.";
      toast.error(msg);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            Send all queued emails
          </DialogTitle>
          <DialogDescription>
            Emails are sent one at a time with a gap between each, so the client's
            Gmail doesn't get flagged by Google.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          <span className="font-semibold">{emailQueuedCount}</span> email
          {emailQueuedCount === 1 ? "" : "s"} will be sent.
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sb-interval">Seconds between emails</Label>
            <Input
              id="sb-interval"
              type="number"
              min={10}
              max={900}
              value={interval}
              onChange={(e) => setInterval(Number(e.target.value))}
            />
            <p className="text-xs text-muted-foreground">Recommended 60–120s.</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sb-jitter">Random extra delay (jitter)</Label>
            <Input
              id="sb-jitter"
              type="number"
              min={0}
              max={180}
              value={jitter}
              onChange={(e) => setJitter(Number(e.target.value))}
            />
            <p className="text-xs text-muted-foreground">
              Adds 0–N random seconds to each gap.
            </p>
          </div>

          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="h-4 w-4" />
            Estimated time: ~{estMin} min
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleStart} disabled={start.isPending}>
            {start.isPending ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Send className="h-4 w-4 mr-1.5" />
            )}
            Start sending
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Progress panel ----------------

function useCountdown(nextSendAt: string | null): number | null {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!nextSendAt) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [nextSendAt]);

  if (!nextSendAt) return null;
  const diffMs = new Date(nextSendAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / 1000));
}

interface SendBatchProgressProps {
  batchId: string;
  onDismiss: () => void;
}

export function SendBatchProgress({
  batchId,
  onDismiss,
}: SendBatchProgressProps) {
  const { data: status } = useSendBatchStatus(batchId);
  const cancel = useCancelSendBatch();
  const qc = useQueryClient();
  const [cancelRequested, setCancelRequested] = useState(false);
  const [invalidated, setInvalidated] = useState(false);

  const countdown = useCountdown(status?.nextSendAt ?? null);

  const isTerminal =
    status?.status === "done" ||
    status?.status === "cancelled" ||
    status?.status === "failed";

  // Refresh the queue/outreach lists once the batch reaches a terminal state.
  useEffect(() => {
    if (isTerminal && !invalidated) {
      setInvalidated(true);
      qc.invalidateQueries({ queryKey: ["queue-today"] });
      qc.invalidateQueries({ queryKey: ["outreaches"] });
      qc.invalidateQueries({ queryKey: ["outreach-counts"] });
    }
  }, [isTerminal, invalidated, qc]);

  if (!status) {
    return (
      <Card className="p-5 border-primary/30 bg-primary/5 flex items-center gap-3">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span className="text-sm text-muted-foreground">Starting batch…</span>
      </Card>
    );
  }

  const remaining = Math.max(0, status.total - status.sent - status.failed);
  const pct = status.total > 0 ? ((status.sent + status.failed) / status.total) * 100 : 0;
  const running = status.status === "running";

  return (
    <Card className="p-5 space-y-4 border-primary/30 bg-primary/5 sticky top-3 z-10 shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          {running ? (
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          ) : status.status === "done" ? (
            <CheckCircle2 className="h-5 w-5 text-primary" />
          ) : (
            <AlertCircle className="h-5 w-5 text-destructive" />
          )}
          <div>
            <div className="font-display text-xl leading-tight">
              {running
                ? "Sending queued emails"
                : status.status === "done"
                ? "All done"
                : status.status === "cancelled"
                ? "Sending cancelled"
                : "Sending failed"}
            </div>
            {running ? (
              <div className="text-xs text-muted-foreground">
                One email at a time, every {status.intervalSeconds}s
                {status.jitterSeconds > 0 ? ` (+0–${status.jitterSeconds}s)` : ""}.
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">
                Sent {status.sent} of {status.total}.{" "}
                {status.failed > 0 ? `${status.failed} failed.` : ""}
              </div>
            )}
          </div>
        </div>

        {isTerminal ? (
          <Button variant="ghost" size="sm" onClick={onDismiss} className="h-7 text-xs">
            <X className="h-3.5 w-3.5 mr-1" />
            Dismiss
          </Button>
        ) : null}
      </div>

      <Progress value={pct} className="h-2" />

      <div className="grid grid-cols-3 gap-3">
        <Counter label="Sent" value={status.sent} accent />
        <Counter label="Failed" value={status.failed} />
        <Counter label="Remaining" value={remaining} />
      </div>

      {running ? (
        <div className="flex flex-col gap-1.5">
          {status.current ? (
            <div className="text-sm truncate">
              <span className="text-muted-foreground">Now sending: </span>
              {status.current}
            </div>
          ) : null}
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock className="h-3.5 w-3.5" />
            {cancelRequested ? (
              <span>Stopping after current email…</span>
            ) : status.nextSendAt && countdown != null ? (
              <span>Next email in {countdown}s</span>
            ) : (
              <span>Sending…</span>
            )}
          </div>
        </div>
      ) : null}

      {running && !cancelRequested ? (
        <div className="flex justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              setCancelRequested(true);
              try {
                await cancel.mutateAsync(batchId);
              } catch {
                setCancelRequested(false);
                toast.error("Could not cancel the batch.");
              }
            }}
          >
            Cancel
          </Button>
        </div>
      ) : null}

      {isTerminal && status.errors.length > 0 ? (
        <Collapsible>
          <CollapsibleTrigger className="text-xs font-medium text-destructive hover:underline">
            View {Math.min(10, status.errors.length)} error
            {status.errors.length === 1 ? "" : "s"}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="mt-2 space-y-1 text-xs text-muted-foreground list-disc pl-4">
              {status.errors.slice(0, 10).map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </Card>
  );
}

function Counter({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-0.5">
        {label}
      </div>
      <div className={`font-display text-2xl ${accent ? "text-primary" : ""}`}>
        {value}
      </div>
    </div>
  );
}
