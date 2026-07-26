import type { FunnelRow } from "./types";

const STAGE_COLORS = [
  "hsl(217 91% 55%)",
  "hsl(210 80% 60%)",
  "hsl(200 85% 55%)",
  "hsl(190 95% 50%)",
  "hsl(180 80% 45%)",
  "hsl(160 70% 45%)",
  "hsl(142 71% 45%)",
];

interface Props {
  data: FunnelRow[];
  title?: string;
  eyebrow?: string;
  subtitle?: string;
}

export function FunnelCard({ data, title = "Conversion funnel", eyebrow = "Pipeline", subtitle = "Where users are in the flow" }: Props) {
  const max = Math.max(...data.map((d) => d.count), 1);
  const anyData = data.some((d) => d.count > 0);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm">
      <div className="flex items-start justify-between gap-3 mb-4 sm:mb-5">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-1">{eyebrow}</div>
          <div className="text-lg sm:text-xl tracking-tight font-semibold text-slate-900">{title}</div>
          <div className="text-xs sm:text-sm text-slate-500 mt-0.5">{subtitle}</div>
        </div>
        {anyData ? (
          <div className="hidden sm:flex items-center gap-2 rounded-full bg-blue-50 text-blue-600 px-3 py-1 text-[11px] font-semibold">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
            Live
          </div>
        ) : null}
      </div>

      {data.length ? (
        <div className="space-y-3.5">
          {data.map((row, i) => {
            const pct = (row.count / max) * 100;
            const prev = i > 0 ? data[i - 1].count : 0;
            const showConv = i > 0 && prev > 0 && row.count > 0;
            const conv = showConv ? Math.round((row.count / prev) * 100) : null;
            const color = STAGE_COLORS[i] ?? STAGE_COLORS[STAGE_COLORS.length - 1];
            return (
              <div key={row.stage}>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                    <span className="text-sm capitalize text-slate-900 font-medium">{row.stage}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    {conv !== null ? (
                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 font-mono text-slate-500">
                        {conv}%
                      </span>
                    ) : null}
                    <span className="text-base text-slate-900 font-semibold tabular-nums">{row.count.toLocaleString()}</span>
                  </div>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  {row.count > 0 ? (
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(pct, 3)}%`,
                        background: `linear-gradient(90deg, ${color}, ${STAGE_COLORS[Math.min(i + 1, STAGE_COLORS.length - 1)]})`,
                      }}
                    />
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-sm text-slate-500 py-8 text-center">No pipeline data yet.</div>
      )}
    </div>
  );
}
