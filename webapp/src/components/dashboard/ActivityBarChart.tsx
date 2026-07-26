import { useState } from "react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis,
  Tooltip, CartesianGrid,
} from "recharts";
import { cn } from "@/lib/utils";
import type { ActivityPoint } from "./types";

type Range = "7d" | "14d";

interface Props {
  data: ActivityPoint[];
  title?: string;
  eyebrow?: string;
}

export function ActivityBarChart({ data, title = "Weekly pipeline", eyebrow = "Activity" }: Props) {
  const [range, setRange] = useState<Range>("7d");
  const slice = range === "7d" ? data.slice(-7) : data;
  const chartData = slice.map((d) => ({
    day: new Date(d.date).toLocaleDateString("en-US", { weekday: "short" }),
    jobs: d.jobs,
    emails: d.emails,
    replies: d.replies,
  }));

  const totals = slice.reduce(
    (acc, d) => ({ jobs: acc.jobs + d.jobs, emails: acc.emails + d.emails, replies: acc.replies + d.replies }),
    { jobs: 0, emails: 0, replies: 0 }
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4 sm:mb-5">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-1">{eyebrow}</div>
          <div className="text-lg sm:text-xl tracking-tight font-semibold text-slate-900">{title}</div>
          <div className="mt-2 sm:mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
            <StatLine label="Jobs" value={totals.jobs} color="hsl(217 91% 55%)" />
            <StatLine label="Emails" value={totals.emails} color="hsl(190 95% 55%)" />
            <StatLine label="Replies" value={totals.replies} color="hsl(142 71% 45%)" />
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 p-1 text-xs shrink-0">
          {(["7d", "14d"] as Range[]).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={cn(
                "px-3 py-1 rounded-full transition",
                range === r ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900"
              )}
            >
              {r === "7d" ? "Last 7" : "Last 14"}
            </button>
          ))}
        </div>
      </div>

      <div className="h-64">
        {chartData.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} barGap={4} barCategoryGap="22%">
              <defs>
                <linearGradient id="bar-jobs" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(217 91% 60%)" />
                  <stop offset="100%" stopColor="hsl(217 91% 48%)" />
                </linearGradient>
                <linearGradient id="bar-emails" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(190 95% 62%)" />
                  <stop offset="100%" stopColor="hsl(190 95% 48%)" />
                </linearGradient>
                <linearGradient id="bar-replies" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(142 71% 52%)" />
                  <stop offset="100%" stopColor="hsl(142 71% 40%)" />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="hsl(214 32% 91%)" strokeDasharray="2 4" vertical={false} />
              <XAxis dataKey="day" stroke="hsl(215 16% 47%)" fontSize={11} tickLine={false} axisLine={false} dy={6} />
              <YAxis stroke="hsl(215 16% 47%)" fontSize={11} tickLine={false} axisLine={false} width={28} />
              <Tooltip cursor={{ fill: "hsl(217 91% 55% / 0.06)" }} content={<CustomTooltip />} />
              <Bar dataKey="jobs" fill="url(#bar-jobs)" radius={[6, 6, 0, 0]} maxBarSize={22} />
              <Bar dataKey="emails" fill="url(#bar-emails)" radius={[6, 6, 0, 0]} maxBarSize={22} />
              <Bar dataKey="replies" fill="url(#bar-replies)" radius={[6, 6, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-sm text-slate-500">No activity yet.</div>
        )}
      </div>
    </div>
  );
}

function StatLine({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className="h-2 w-2 rounded-full" style={{ background: color }} />
      <span className="text-slate-500">{label}</span>
      <span className="text-base text-slate-900 font-semibold">{value}</span>
    </div>
  );
}

interface TooltipPayload { name: string; value: number; color: string; dataKey: string }
function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: TooltipPayload[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-lg px-3 py-2 text-xs">
      <div className="text-slate-500 mb-1 font-medium">{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
          <span className="capitalize text-slate-500">{p.name}:</span>
          <span className="font-mono text-slate-900">{p.value}</span>
        </div>
      ))}
    </div>
  );
}
