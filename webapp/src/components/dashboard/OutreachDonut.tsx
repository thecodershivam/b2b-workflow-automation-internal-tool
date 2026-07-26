import { ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Mail } from "lucide-react";
import type { DonutStats } from "./types";

interface Slice { name: string; value: number; color: string }

interface Props {
  stats: DonutStats;
  title?: string;
  eyebrow?: string;
  centerLabel?: string;
}

export function OutreachDonut({ stats, title = "Email performance", eyebrow = "Outreach", centerLabel = "Emails sent" }: Props) {
  const pending = Math.max(stats.emailsSent - stats.emailsOpened, 0);
  const opens = Math.max(stats.emailsOpened - stats.replies, 0);
  const replies = stats.replies;
  const total = pending + opens + replies;

  const slices: Slice[] = [
    { name: "Replies", value: replies, color: "hsl(142 71% 45%)" },
    { name: "Opens", value: opens, color: "hsl(190 95% 55%)" },
    { name: "Pending", value: pending, color: "hsl(217 91% 80%)" },
  ];

  const pieData = total > 0
    ? slices.filter((s) => s.value > 0)
    : [{ name: "placeholder", value: 1, color: "hsl(214 32% 91%)" }];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm h-full flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-1">{eyebrow}</div>
          <div className="text-lg sm:text-xl tracking-tight font-semibold text-slate-900">{title}</div>
          <div className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {stats.emailsSent} sent · {stats.openRate}% opens · {stats.replyRate}% replies
          </div>
        </div>
        <div className="h-9 w-9 rounded-full bg-cyan-50 text-cyan-600 flex items-center justify-center flex-shrink-0">
          <Mail className="h-4 w-4" />
        </div>
      </div>

      <div className="flex-1 min-h-[200px] sm:min-h-[220px] relative mt-3">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={pieData}
              innerRadius="65%"
              outerRadius="92%"
              paddingAngle={total > 0 ? 2 : 0}
              dataKey="value"
              stroke="none"
              startAngle={90}
              endAngle={-270}
            >
              {pieData.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <div className="text-[32px] leading-none tracking-tight font-semibold text-slate-900">{stats.emailsSent}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mt-1">{centerLabel}</div>
        </div>
      </div>

      {total === 0 ? (
        <div className="mt-3 text-center text-xs text-slate-500/80">
          Send your first email to see stats
        </div>
      ) : null}

      <div className="mt-4 space-y-1.5 pt-3 border-t border-slate-200">
        {slices.map((s) => {
          const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
          return (
            <div key={s.name} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                <span className="text-slate-500">{s.name}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-slate-900 tabular-nums">{s.value}</span>
                <span className="font-mono text-slate-500 tabular-nums w-9 text-right">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
