import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Workflow, Mail, Linkedin, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useCadences, useApplyCadence, CHANNEL_LABEL } from "@/hooks/useCadences";
import type { Cadence, CadenceChannel } from "@/types";
import { cn } from "@/lib/utils";

interface ApplyCadenceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  campaignCompanyId: string;
  companyName: string;
  currentCadenceId?: string | null;
}

export function ApplyCadenceDialog({
  open,
  onOpenChange,
  clientId,
  campaignCompanyId,
  companyName,
  currentCadenceId,
}: ApplyCadenceDialogProps) {
  const { data: cadences, isPending } = useCadences(clientId);
  const apply = useApplyCadence();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );

  useEffect(() => {
    if (open) {
      setSelectedId(currentCadenceId ?? cadences?.[0]?.id ?? null);
      setStartDate(new Date().toISOString().slice(0, 10));
    }
  }, [open, cadences, currentCadenceId]);

  const selected = cadences?.find((c) => c.id === selectedId);

  const handleApply = async () => {
    if (!selectedId) {
      toast.error("Pick a cadence");
      return;
    }
    try {
      await apply.mutateAsync({
        cadenceId: selectedId,
        campaignCompanyId,
        startDate: new Date(startDate).toISOString(),
      });
      toast.success(`Cadence applied to ${companyName}`);
      onOpenChange(false);
    } catch (err) {
      toast.error((err as Error).message ?? "Apply failed");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl">
            <Workflow className="h-4 w-4 text-amber-500" />
            Apply a cadence to {companyName}
          </DialogTitle>
          <DialogDescription className="text-xs">
            A cadence schedules a multi-touch sequence — email + LinkedIn — across the next few weeks. You can mark each touch sent or skipped as you go.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
            {isPending ? (
              <div className="text-xs text-muted-foreground">Loading cadences…</div>
            ) : !cadences || cadences.length === 0 ? (
              <div className="text-xs text-muted-foreground">No cadences available.</div>
            ) : (
              cadences.map((c) => (
                <CadenceListItem
                  key={c.id}
                  cadence={c}
                  selected={c.id === selectedId}
                  onSelect={() => setSelectedId(c.id)}
                />
              ))
            )}
          </div>
          <div className="border rounded-lg p-3 bg-secondary/20 min-h-[300px]">
            {selected ? (
              <CadencePreview cadence={selected} />
            ) : (
              <div className="text-xs text-muted-foreground italic h-full flex items-center justify-center">
                Pick a cadence to preview its touches
              </div>
            )}
          </div>
        </div>

        <div className="border-t pt-3 mt-1">
          <Label className="text-xs">Start date</Label>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="mt-1.5 max-w-xs"
          />
          {selected ? (
            <p className="text-[11px] text-muted-foreground mt-1.5">
              Last touch will be scheduled around{" "}
              <span className="font-medium text-foreground">
                {new Date(
                  new Date(startDate).getTime() +
                    selected.totalDays * 24 * 60 * 60 * 1000,
                ).toLocaleDateString()}
              </span>{" "}
              ({selected.totalDays} days from start).
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleApply} disabled={apply.isPending || !selectedId}>
            {apply.isPending ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Workflow className="h-4 w-4 mr-1.5" />
            )}
            Apply cadence
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CadenceListItem({
  cadence,
  selected,
  onSelect,
}: {
  cadence: Cadence;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "w-full text-left rounded-lg border p-3 transition-all",
        selected
          ? "border-amber-500 bg-amber-50/30 dark:bg-amber-950/10"
          : "border-border hover:border-primary/40",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="font-medium text-sm">{cadence.name}</div>
        {cadence.isBuiltIn ? (
          <Badge variant="secondary" className="h-4 text-[10px] shrink-0">
            Built-in
          </Badge>
        ) : null}
      </div>
      {cadence.description ? (
        <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
          {cadence.description}
        </p>
      ) : null}
      <div className="flex items-center gap-2 mt-1.5 text-[10px] text-muted-foreground">
        <span>{cadence.steps.length} touches</span>
        <span>·</span>
        <span>{cadence.totalDays} days</span>
        <span>·</span>
        <span className="capitalize">{cadence.audience.replace(/_/g, " ")}</span>
      </div>
    </button>
  );
}

function CadencePreview({ cadence }: { cadence: Cadence }) {
  return (
    <div className="space-y-2">
      <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
        {cadence.steps.length}-touch preview
      </div>
      <div className="relative">
        <div className="absolute left-3 top-2 bottom-2 w-px bg-border" />
        {cadence.steps.map((s) => (
          <div key={s.stepNumber} className="relative pl-8 pb-3">
            <div className="absolute left-1.5 top-0.5 h-3 w-3 rounded-full bg-amber-500 ring-2 ring-background" />
            <div className="flex items-center gap-2">
              <ChannelIcon channel={s.channel} />
              <span className="text-xs font-medium">
                Day {s.dayOffset} · {CHANNEL_LABEL[s.channel]}
              </span>
            </div>
            {s.subjectTemplate ? (
              <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                Subject: {s.subjectTemplate}
              </div>
            ) : null}
            {s.hint ? (
              <div className="text-[10px] text-amber-700 dark:text-amber-300 mt-0.5 italic">
                {s.hint}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function ChannelIcon({ channel }: { channel: CadenceChannel }) {
  if (channel === "email") return <Mail className="h-3 w-3 text-blue-600" />;
  return <Linkedin className="h-3 w-3 text-cyan-600" />;
}
