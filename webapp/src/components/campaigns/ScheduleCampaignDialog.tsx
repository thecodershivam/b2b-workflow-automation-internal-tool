import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useClients } from "@/hooks/useClients";
import { useCampaignPreview, useCreateCampaign } from "@/hooks/useCampaigns";
import { ApiError } from "@/lib/api";
import { format } from "date-fns";
import { Loader2, CalendarClock, AlertTriangle, Clock } from "lucide-react";
import { toast } from "sonner";

const LS_INTERVAL = "campaign.interval";
const LS_JITTER = "campaign.jitter";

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

// Build a value compatible with <input type="datetime-local"> for a Date,
// in the user's local timezone (yyyy-MM-ddTHH:mm).
function toLocalInputValue(d: Date): string {
  return format(d, "yyyy-MM-dd'T'HH:mm");
}

interface ScheduleCampaignDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ScheduleCampaignDialog({
  open,
  onOpenChange,
}: ScheduleCampaignDialogProps) {
  const { data: clients } = useClients();
  const create = useCreateCampaign();

  const [name, setName] = useState("");
  const [scope, setScope] = useState<"all" | "client">("all");
  const [clientId, setClientId] = useState<string>("");
  const [sendAtLocal, setSendAtLocal] = useState("");
  const [interval, setInterval] = useState(90);
  const [jitter, setJitter] = useState(20);

  const preview = useCampaignPreview(scope, clientId || undefined);
  const queuedCount = preview.data?.queuedCount ?? 0;

  // Reset the form to sensible defaults whenever the dialog opens.
  useEffect(() => {
    if (!open) return;
    const inOneHour = new Date(Date.now() + 60 * 60 * 1000);
    setName(`Scheduled send · ${format(new Date(), "MMM d")}`);
    setScope("all");
    setClientId("");
    setSendAtLocal(toLocalInputValue(inOneHour));
    setInterval(clampNum(readStored(LS_INTERVAL, 90), 10, 900, 90));
    setJitter(clampNum(readStored(LS_JITTER, 20), 0, 180, 20));
  }, [open]);

  const sendAtDate = sendAtLocal ? new Date(sendAtLocal) : null;
  const isFuture = sendAtDate ? sendAtDate.getTime() > Date.now() : false;

  // Rough throughput hint: one email every (interval + half the jitter) seconds.
  const perHour = useMemo(() => {
    const avgGap = interval + jitter / 2;
    return avgGap > 0 ? Math.round(3600 / avgGap) : 0;
  }, [interval, jitter]);

  const canSubmit =
    name.trim().length > 0 &&
    isFuture &&
    (scope === "all" || !!clientId) &&
    !create.isPending;

  const handleSubmit = async () => {
    if (!sendAtDate || !isFuture) {
      toast.error("Pick a send time in the future.");
      return;
    }
    const safeInterval = clampNum(interval, 10, 900, 90);
    const safeJitter = clampNum(jitter, 0, 180, 20);
    localStorage.setItem(LS_INTERVAL, String(safeInterval));
    localStorage.setItem(LS_JITTER, String(safeJitter));
    try {
      await create.mutateAsync({
        name: name.trim(),
        scope,
        clientId: scope === "client" ? clientId : undefined,
        sendAt: sendAtDate.toISOString(),
        intervalSeconds: safeInterval,
        jitterSeconds: safeJitter,
      });
      toast.success("Campaign scheduled");
      onOpenChange(false);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Could not schedule the send.";
      toast.error(msg);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            Schedule a send
          </DialogTitle>
          <DialogDescription>
            Pick a future time and we'll send the queued emails automatically,
            one at a time with a gap between each.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cm-name">Name</Label>
            <Input
              id="cm-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Who to send for</Label>
            <Select
              value={scope}
              onValueChange={(v) => setScope(v as "all" | "client")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All clients</SelectItem>
                <SelectItem value="client">Specific client</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {scope === "client" ? (
            <div className="space-y-1.5">
              <Label>Client</Label>
              <Select value={clientId} onValueChange={setClientId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a client…" />
                </SelectTrigger>
                <SelectContent>
                  {(clients ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {/* Live preview */}
          {scope === "client" && !clientId ? (
            <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
              Pick a client to see how many emails are queued.
            </div>
          ) : queuedCount > 0 ? (
            <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
              <span className="font-semibold">{queuedCount}</span> queued email
              {queuedCount === 1 ? "" : "s"} will be sent.
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>
                Nothing is queued yet. You can still schedule — more may be
                queued before the send time.
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="cm-sendat">Send at</Label>
            <Input
              id="cm-sendat"
              type="datetime-local"
              value={sendAtLocal}
              onChange={(e) => setSendAtLocal(e.target.value)}
            />
            {sendAtLocal && !isFuture ? (
              <p className="text-xs text-destructive">
                Pick a time in the future.
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cm-interval">Seconds between emails</Label>
              <Input
                id="cm-interval"
                type="number"
                min={10}
                max={900}
                value={interval}
                onChange={(e) => setInterval(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cm-jitter">Random extra delay</Label>
              <Input
                id="cm-jitter"
                type="number"
                min={0}
                max={180}
                value={jitter}
                onChange={(e) => setJitter(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="h-4 w-4" />≈ {perHour} email
            {perHour === 1 ? "" : "s"}/hour
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={!canSubmit}>
            {create.isPending ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <CalendarClock className="h-4 w-4 mr-1.5" />
            )}
            Schedule send
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
