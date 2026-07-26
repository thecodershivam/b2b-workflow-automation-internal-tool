import { Mail, Linkedin, Check, X, Reply } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CadenceTouch, CadenceChannel } from "@/types";

interface CadenceProgressStripProps {
  touches: CadenceTouch[];
  compact?: boolean;
  onTouchClick?: (touch: CadenceTouch) => void;
}

export function CadenceProgressStrip({
  touches,
  compact,
  onTouchClick,
}: CadenceProgressStripProps) {
  if (touches.length === 0) return null;
  const now = Date.now();
  return (
    <div
      className={cn("flex items-center gap-1", compact ? "gap-0.5" : "gap-1")}
    >
      {touches.map((t) => {
        const overdue =
          t.status === "pending" && new Date(t.scheduledFor).getTime() < now;
        return (
          <button
            key={t.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTouchClick?.(t);
            }}
            disabled={!onTouchClick}
            title={tooltipFor(t)}
            className={cn(
              "rounded-full flex items-center justify-center transition-all border",
              compact ? "h-4 w-4" : "h-6 w-6",
              statusClass(t.status, overdue),
              onTouchClick ? "cursor-pointer hover:scale-110" : "cursor-default",
            )}
          >
            <StatusIcon
              touch={t}
              size={compact ? "xs" : "sm"}
              overdue={overdue}
            />
          </button>
        );
      })}
    </div>
  );
}

function StatusIcon({
  touch,
  size,
  overdue,
}: {
  touch: CadenceTouch;
  size: "xs" | "sm";
  overdue: boolean;
}) {
  const cls = size === "xs" ? "h-2 w-2" : "h-3 w-3";
  if (touch.status === "sent") return <Check className={cls} />;
  if (touch.status === "skipped") return <X className={cls} />;
  if (touch.status === "replied") return <Reply className={cls} />;
  // pending — show channel glyph
  if (overdue) return <DotPulse />;
  return <ChannelGlyph channel={touch.channel} size={size} />;
}

function ChannelGlyph({ channel, size }: { channel: CadenceChannel; size: "xs" | "sm" }) {
  const cls = size === "xs" ? "h-2 w-2" : "h-3 w-3";
  if (channel === "email") return <Mail className={cls} />;
  return <Linkedin className={cls} />;
}

function DotPulse() {
  return <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />;
}

function statusClass(status: CadenceTouch["status"], overdue: boolean): string {
  if (status === "sent")
    return "bg-emerald-500 text-white border-emerald-500";
  if (status === "replied")
    return "bg-violet-500 text-white border-violet-500";
  if (status === "skipped")
    return "bg-secondary text-muted-foreground border-border";
  if (overdue)
    return "bg-amber-100 text-amber-700 border-amber-400 dark:bg-amber-950/40 dark:text-amber-300";
  return "bg-card text-muted-foreground border-border";
}

function tooltipFor(t: CadenceTouch): string {
  const when = new Date(t.scheduledFor).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
  return `Step ${t.stepNumber} · ${t.channel.replace(/_/g, " ")} · ${t.status} · ${when}`;
}
