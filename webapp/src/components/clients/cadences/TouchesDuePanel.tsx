import { useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Mail, Linkedin, AlertCircle, Check, Clock, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { useUpdateCadenceTouch, CHANNEL_LABEL } from "@/hooks/useCadences";
import { toast } from "sonner";
import type { CadenceEnrollmentDetail, CadenceTouch } from "@/types";

interface TouchesDuePanelProps {
  enrollments: CadenceEnrollmentDetail[];
  onOpenCompany: (campaignCompanyId: string) => void;
}

type DueTouch = {
  touch: CadenceTouch;
  enrollment: CadenceEnrollmentDetail;
  isOverdue: boolean;
};

export function TouchesDuePanel({ enrollments, onOpenCompany }: TouchesDuePanelProps) {
  const update = useUpdateCadenceTouch();

  const { todays, overdue } = useMemo(() => {
    const now = Date.now();
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    const endMs = endOfToday.getTime();

    const todays: DueTouch[] = [];
    const overdue: DueTouch[] = [];

    for (const e of enrollments) {
      for (const t of e.touches) {
        if (t.status !== "pending") continue;
        const ts = new Date(t.scheduledFor).getTime();
        if (ts < now) {
          overdue.push({ touch: t, enrollment: e, isOverdue: true });
        } else if (ts <= endMs) {
          todays.push({ touch: t, enrollment: e, isOverdue: false });
        }
      }
    }

    overdue.sort(
      (a, b) =>
        new Date(a.touch.scheduledFor).getTime() -
        new Date(b.touch.scheduledFor).getTime(),
    );
    todays.sort(
      (a, b) =>
        new Date(a.touch.scheduledFor).getTime() -
        new Date(b.touch.scheduledFor).getTime(),
    );

    return { todays, overdue };
  }, [enrollments]);

  const total = todays.length + overdue.length;

  if (total === 0) {
    return (
      <Card className="p-4 border-dashed bg-secondary/10">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-emerald-100 dark:bg-emerald-950/40 flex items-center justify-center">
            <Inbox className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
          </div>
          <div>
            <div className="text-sm font-medium">No touches due today</div>
            <div className="text-xs text-muted-foreground">
              Apply a cadence to a company to start scheduling outreach.
            </div>
          </div>
        </div>
      </Card>
    );
  }

  const markSent = async (touchId: string, stepNumber: number) => {
    try {
      await update.mutateAsync({ id: touchId, status: "sent" });
      toast.success(`Step ${stepNumber} marked sent`);
    } catch (err) {
      toast.error((err as Error).message ?? "Update failed");
    }
  };

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Inbox className="h-4 w-4 text-amber-500" />
          <span className="text-sm font-semibold">Touches due today</span>
          {overdue.length > 0 ? (
            <Badge
              variant="outline"
              className="h-5 text-[10px] border-amber-400 text-amber-700 dark:text-amber-300"
            >
              {overdue.length} overdue
            </Badge>
          ) : null}
          <Badge variant="secondary" className="h-5 text-[10px]">
            {total}
          </Badge>
        </div>
      </div>

      <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
        {[...overdue, ...todays].map(({ touch, enrollment, isOverdue }) => (
          <button
            key={touch.id}
            type="button"
            onClick={() => onOpenCompany(enrollment.campaignCompanyId)}
            className={cn(
              "w-full text-left rounded-md border p-2.5 flex items-center gap-2.5 transition-colors hover:border-primary/40",
              isOverdue ? "border-amber-400/60 bg-amber-50/30 dark:bg-amber-950/10" : "border-border",
            )}
          >
            {touch.channel === "email" ? (
              <Mail className="h-3.5 w-3.5 text-blue-600 shrink-0" />
            ) : (
              <Linkedin className="h-3.5 w-3.5 text-cyan-600 shrink-0" />
            )}
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium truncate">
                Step {touch.stepNumber} · {CHANNEL_LABEL[touch.channel]}
              </div>
              <div className="text-[10px] text-muted-foreground truncate">
                {enrollment.cadence.name}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {isOverdue ? (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                  <AlertCircle className="h-2.5 w-2.5" />
                  {formatDistanceToNow(new Date(touch.scheduledFor), { addSuffix: true })}
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground">
                  <Clock className="h-2.5 w-2.5" />
                  {formatDistanceToNow(new Date(touch.scheduledFor), { addSuffix: true })}
                </span>
              )}
              <Button
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[10px]"
                onClick={(e) => {
                  e.stopPropagation();
                  markSent(touch.id, touch.stepNumber);
                }}
              >
                <Check className="h-2.5 w-2.5 mr-1" />
                Sent
              </Button>
            </div>
          </button>
        ))}
      </div>
    </Card>
  );
}
