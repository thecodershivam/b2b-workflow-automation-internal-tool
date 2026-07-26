import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Mail,
  Linkedin,
  Check,
  X,
  Copy,
  Reply,
  Clock,
  AlertCircle,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  useUpdateCadenceTouch,
  useDeleteCadenceEnrollment,
  CHANNEL_LABEL,
} from "@/hooks/useCadences";
import type {
  CadenceEnrollmentDetail,
  CadenceTouch,
  CadenceChannel,
} from "@/types";
import { formatDistanceToNow } from "date-fns";

interface CadenceTouchListProps {
  enrollment: CadenceEnrollmentDetail;
  onRemoved?: () => void;
}

export function CadenceTouchList({ enrollment, onRemoved }: CadenceTouchListProps) {
  const update = useUpdateCadenceTouch();
  const remove = useDeleteCadenceEnrollment();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const mark = async (touch: CadenceTouch, status: CadenceTouch["status"]) => {
    try {
      await update.mutateAsync({ id: touch.id, status });
      toast.success(`Step ${touch.stepNumber} · ${status}`);
    } catch (err) {
      toast.error((err as Error).message ?? "Update failed");
    }
  };

  const copy = async (touch: CadenceTouch) => {
    const text =
      (touch.subjectTemplate ? `Subject: ${touch.subjectTemplate}\n\n` : "") +
      touch.bodyTemplate;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Copy failed");
    }
  };

  const handleRemove = async () => {
    try {
      await remove.mutateAsync(enrollment.id);
      toast.success("Cadence removed");
      onRemoved?.();
    } catch (err) {
      toast.error((err as Error).message ?? "Remove failed");
    }
  };

  const now = Date.now();

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm font-medium">{enrollment.cadence.name}</div>
          <div className="text-[11px] text-muted-foreground">
            Started{" "}
            {formatDistanceToNow(new Date(enrollment.startedAt), {
              addSuffix: true,
            })}{" "}
            · {enrollment.touches.filter((t) => t.status !== "pending").length}/
            {enrollment.touches.length} touches done
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleRemove}
          className="text-destructive hover:text-destructive h-7 text-xs"
        >
          Remove cadence
        </Button>
      </div>

      <div className="space-y-1.5">
        {enrollment.touches.map((t) => {
          const overdue =
            t.status === "pending" && new Date(t.scheduledFor).getTime() < now;
          const expanded = expandedId === t.id;
          return (
            <div
              key={t.id}
              className={cn(
                "rounded-md border bg-card transition-colors",
                overdue ? "border-amber-400/60" : "border-border",
              )}
            >
              <button
                type="button"
                onClick={() => setExpandedId(expanded ? null : t.id)}
                className="w-full p-2.5 text-left flex items-center gap-2.5"
              >
                <StatusBadge status={t.status} overdue={overdue} />
                <ChannelIcon channel={t.channel} />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium truncate">
                    Step {t.stepNumber} · {CHANNEL_LABEL[t.channel]}
                  </div>
                  <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                    {overdue ? (
                      <span className="inline-flex items-center gap-0.5 text-amber-700 dark:text-amber-300 font-medium">
                        <AlertCircle className="h-2.5 w-2.5" />
                        Overdue
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="h-2.5 w-2.5" />
                        {t.status === "sent" && t.sentAt
                          ? `Sent ${formatDistanceToNow(new Date(t.sentAt), { addSuffix: true })}`
                          : t.status === "pending"
                          ? `Due ${formatDistanceToNow(new Date(t.scheduledFor), { addSuffix: true })}`
                          : t.status === "skipped"
                          ? "Skipped"
                          : t.status === "replied"
                          ? "Replied"
                          : ""}
                      </span>
                    )}
                  </div>
                </div>
                <ChevronDown
                  className={cn(
                    "h-3 w-3 text-muted-foreground transition-transform",
                    expanded ? "rotate-180" : "",
                  )}
                />
              </button>

              {expanded ? (
                <div className="px-2.5 pb-2.5 border-t border-border/60 pt-2 space-y-2">
                  {t.subjectTemplate ? (
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                        Subject
                      </div>
                      <div className="text-xs mt-0.5">{t.subjectTemplate}</div>
                    </div>
                  ) : null}
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Body template
                    </div>
                    <div className="text-xs mt-0.5 whitespace-pre-wrap text-foreground/90 leading-relaxed">
                      {t.bodyTemplate}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => copy(t)}
                    >
                      <Copy className="h-3 w-3 mr-1" />
                      Copy
                    </Button>
                    {t.status !== "sent" && t.status !== "replied" ? (
                      <Button
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => mark(t, "sent")}
                      >
                        <Check className="h-3 w-3 mr-1" />
                        Mark sent
                      </Button>
                    ) : null}
                    {t.status !== "replied" && t.status === "sent" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => mark(t, "replied")}
                      >
                        <Reply className="h-3 w-3 mr-1" />
                        Mark replied
                      </Button>
                    ) : null}
                    {t.status === "pending" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs text-muted-foreground"
                        onClick={() => mark(t, "skipped")}
                      >
                        <X className="h-3 w-3 mr-1" />
                        Skip
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ChannelIcon({ channel }: { channel: CadenceChannel }) {
  if (channel === "email") return <Mail className="h-3.5 w-3.5 text-blue-600" />;
  return <Linkedin className="h-3.5 w-3.5 text-cyan-600" />;
}

function StatusBadge({
  status,
  overdue,
}: {
  status: CadenceTouch["status"];
  overdue: boolean;
}) {
  if (status === "sent") {
    return (
      <Badge
        variant="default"
        className="h-5 px-1.5 text-[10px] bg-emerald-500 hover:bg-emerald-500 shrink-0"
      >
        Sent
      </Badge>
    );
  }
  if (status === "replied") {
    return (
      <Badge
        variant="default"
        className="h-5 px-1.5 text-[10px] bg-violet-500 hover:bg-violet-500 shrink-0"
      >
        Replied
      </Badge>
    );
  }
  if (status === "skipped") {
    return (
      <Badge variant="secondary" className="h-5 px-1.5 text-[10px] shrink-0">
        Skipped
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className={cn(
        "h-5 px-1.5 text-[10px] shrink-0",
        overdue
          ? "border-amber-400 text-amber-700 dark:text-amber-300"
          : "text-muted-foreground",
      )}
    >
      Pending
    </Badge>
  );
}
