import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

export type StatTone = "blue" | "cyan" | "green" | "amber";

const toneStyles: Record<
  StatTone,
  {
    card: string;
    label: string;
    value: string;
    pill: string;
    icon: string;
    sparkStroke: string;
  }
> = {
  blue: {
    card: "bg-gradient-to-br from-[hsl(221_83%_55%)] to-[hsl(221_83%_45%)] text-white border-transparent",
    label: "text-white/75",
    value: "text-white",
    pill: "bg-white/15 text-white",
    icon: "bg-white/15 text-white",
    sparkStroke: "rgba(255,255,255,0.7)",
  },
  cyan: {
    card: "bg-gradient-to-br from-[hsl(189_95%_60%)] to-[hsl(189_95%_50%)] text-white border-transparent",
    label: "text-white/80",
    value: "text-white",
    pill: "bg-white/20 text-white",
    icon: "bg-white/20 text-white",
    sparkStroke: "rgba(255,255,255,0.75)",
  },
  green: {
    card: "bg-gradient-to-br from-[hsl(142_55%_94%)] to-[hsl(142_55%_88%)] text-foreground border-[hsl(142_55%_80%)]",
    label: "text-emerald-900/70",
    value: "text-emerald-950",
    pill: "bg-white/70 text-emerald-800",
    icon: "bg-white text-emerald-700",
    sparkStroke: "rgb(16 185 129)",
  },
  amber: {
    card: "bg-gradient-to-br from-[hsl(38_92%_94%)] to-[hsl(38_92%_88%)] text-foreground border-[hsl(38_92%_80%)]",
    label: "text-amber-900/70",
    value: "text-amber-950",
    pill: "bg-white/70 text-amber-800",
    icon: "bg-white text-amber-700",
    sparkStroke: "rgb(245 158 11)",
  },
};

export interface StatCardProps {
  label: string;
  value: number | string;
  pill?: string;
  tone: StatTone;
  icon: LucideIcon;
  sparkline?: number[];
}

export function StatCard({
  label,
  value,
  pill,
  tone,
  icon: Icon,
  sparkline,
}: StatCardProps) {
  const styles = toneStyles[tone];
  return (
    <Card className={cn("p-5 lg:p-6 relative overflow-hidden", styles.card)}>
      <div className="flex items-start justify-between gap-3">
        <div className="text-[10px] uppercase tracking-[0.18em] font-semibold leading-none mt-1">
          <span className={styles.label}>{label}</span>
        </div>
        <div
          className={cn(
            "h-9 w-9 rounded-full flex items-center justify-center shrink-0",
            styles.icon
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>

      <div className={cn("mt-4 font-display text-5xl leading-none", styles.value)}>
        {value}
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        {pill ? (
          <span
            className={cn(
              "text-[11px] font-medium px-2.5 py-1 rounded-full inline-flex items-center gap-1",
              styles.pill
            )}
          >
            <span aria-hidden>↗</span>
            {pill}
          </span>
        ) : (
          <span />
        )}
        {sparkline && sparkline.length > 1 ? (
          <Sparkline values={sparkline} stroke={styles.sparkStroke} />
        ) : null}
      </div>
    </Card>
  );
}

function Sparkline({ values, stroke }: { values: number[]; stroke: string }) {
  const w = 90;
  const h = 30;
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const range = max - min || 1;
  const step = values.length > 1 ? w / (values.length - 1) : w;

  const points = values
    .map((v, i) => {
      const x = i * step;
      const y = h - ((v - min) / range) * h;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const areaPoints = `0,${h} ${points} ${w},${h}`;

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="opacity-80 shrink-0"
      aria-hidden
    >
      <polygon points={areaPoints} fill={stroke} opacity="0.15" />
      <polyline
        points={points}
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
