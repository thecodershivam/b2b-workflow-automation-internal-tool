import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area } from "recharts";
import { cn } from "@/lib/utils";
import type { KpiTone } from "./types";

const TONE_STYLES: Record<KpiTone, { bg: string; label: string; value: string; pill: string; stroke: string }> = {
  blue: {
    bg: "bg-[hsl(217_91%_55%)]",
    label: "text-white/80",
    value: "text-white",
    pill: "bg-white/15 text-white",
    stroke: "rgba(255,255,255,0.9)",
  },
  cyan: {
    bg: "bg-[hsl(190_95%_55%)]",
    label: "text-white/85",
    value: "text-white",
    pill: "bg-white/20 text-white",
    stroke: "rgba(255,255,255,0.9)",
  },
  violet: {
    bg: "bg-[hsl(210_70%_96%)]",
    label: "text-slate-600",
    value: "text-slate-900",
    pill: "bg-white text-slate-700",
    stroke: "hsl(217 91% 55%)",
  },
  emerald: {
    bg: "bg-[hsl(160_60%_96%)]",
    label: "text-emerald-700/80",
    value: "text-slate-900",
    pill: "bg-white text-emerald-700",
    stroke: "hsl(142 71% 45%)",
  },
  amber: {
    bg: "bg-[hsl(38_90%_96%)]",
    label: "text-amber-700/80",
    value: "text-slate-900",
    pill: "bg-white text-amber-700",
    stroke: "hsl(38 92% 50%)",
  },
  neutral: {
    bg: "bg-white border border-slate-200",
    label: "text-slate-500",
    value: "text-slate-900",
    pill: "bg-slate-100 text-slate-700",
    stroke: "hsl(215 16% 47%)",
  },
};

interface KpiCardProps {
  tone?: KpiTone;
  label: string;
  value: string | number;
  trend?: string;
  trendDir?: "up" | "down" | "flat";
  sparkline?: number[];
  icon?: React.ComponentType<{ className?: string }>;
}

export function KpiCard({ tone = "neutral", label, value, trend, trendDir = "flat", sparkline, icon: Icon }: KpiCardProps) {
  const t = TONE_STYLES[tone];
  const series = (sparkline?.length ? sparkline : [2, 3, 2, 4, 3, 5, 4]).map((v, i) => ({ i, v }));
  const TrendIcon = trendDir === "down" ? ArrowDownRight : ArrowUpRight;

  return (
    <div className={cn("group relative rounded-2xl p-3.5 sm:p-5 shadow-sm overflow-hidden transition hover:-translate-y-0.5 hover:shadow-md", t.bg)}>
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <div className={cn("text-[10px] sm:text-[11px] font-medium uppercase tracking-wider truncate", t.label)}>{label}</div>
          <div className={cn("mt-1.5 sm:mt-2 text-[22px] sm:text-[28px] leading-none tracking-tight font-semibold", t.value)}>{value}</div>
        </div>
        {Icon ? (
          <div className={cn("h-7 w-7 sm:h-8 sm:w-8 rounded-full flex items-center justify-center flex-shrink-0", tone === "blue" || tone === "cyan" ? "bg-white/15 text-white" : "bg-white text-slate-700 shadow-sm")}>
            <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </div>
        ) : null}
      </div>

      <div className="mt-3 sm:mt-4 flex items-end justify-between gap-2 sm:gap-3">
        {trend ? (
          <div className={cn("inline-flex items-center gap-1 rounded-full px-1.5 sm:px-2 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-semibold min-w-0", t.pill)}>
            <TrendIcon className={cn("h-3 w-3 shrink-0", trendDir === "down" && "rotate-180")} />
            <span className="truncate">{trend}</span>
          </div>
        ) : <div />}
        <div className="h-8 sm:h-10 w-16 sm:w-24 opacity-90 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={`spark-${tone}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={t.stroke} stopOpacity={0.6} />
                  <stop offset="100%" stopColor={t.stroke} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area type="monotone" dataKey="v" stroke={t.stroke} strokeWidth={1.75} fill={`url(#spark-${tone})`} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
