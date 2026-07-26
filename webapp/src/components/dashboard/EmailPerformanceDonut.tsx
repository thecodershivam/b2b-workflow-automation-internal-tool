import { useMemo } from "react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import { Card } from "@/components/ui/card";

interface EmailPerformanceDonutProps {
  totalSent: number;
  totalReplied: number;
  awaitingReply: number;
  replyRate: number;
}

const COLORS = {
  replied: "hsl(142 70% 45%)",
  awaiting: "hsl(38 92% 55%)",
  noReply: "hsl(221 13% 75%)",
};

export function EmailPerformanceDonut({
  totalSent,
  totalReplied,
  awaitingReply,
  replyRate,
}: EmailPerformanceDonutProps) {
  const noReply = Math.max(0, totalSent - totalReplied - awaitingReply);

  const data = useMemo(
    () => [
      { name: "Replied", value: totalReplied, color: COLORS.replied },
      { name: "Awaiting", value: awaitingReply, color: COLORS.awaiting },
      { name: "No reply", value: noReply, color: COLORS.noReply },
    ].filter((d) => d.value > 0),
    [totalReplied, awaitingReply, noReply]
  );

  const hasData = totalSent > 0;

  return (
    <Card className="p-5 lg:p-6 h-full">
      <div className="text-[10px] uppercase tracking-[0.18em] font-semibold text-muted-foreground">
        Email performance
      </div>
      <h2 className="font-display text-2xl lg:text-3xl mt-1">Reply breakdown</h2>
      <p className="text-xs text-muted-foreground mt-1">
        How your outreach is converting into conversations.
      </p>

      <div className="relative mt-4 flex items-center justify-center">
        {hasData ? (
          <div className="h-[200px] w-full relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={2}
                  dataKey="value"
                  stroke="hsl(var(--card))"
                  strokeWidth={2}
                >
                  {data.map((d) => (
                    <Cell key={d.name} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <div className="font-display text-4xl leading-none">{replyRate}%</div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1">
                Reply rate
              </div>
            </div>
          </div>
        ) : (
          <div className="h-[200px] w-full flex items-center justify-center text-sm text-muted-foreground">
            No outreach sent yet.
          </div>
        )}
      </div>

      <div className="mt-4 space-y-2">
        <LegendRow color={COLORS.replied} label="Replied" value={totalReplied} />
        <LegendRow color={COLORS.awaiting} label="Awaiting reply" value={awaitingReply} />
        <LegendRow color={COLORS.noReply} label="No reply yet" value={noReply} />
      </div>
    </Card>
  );
}

function LegendRow({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-center justify-between text-xs">
      <div className="flex items-center gap-2 text-muted-foreground">
        <span
          className="h-2.5 w-2.5 rounded-full shrink-0"
          style={{ backgroundColor: color }}
        />
        {label}
      </div>
      <div className="text-foreground font-medium tabular-nums">{value}</div>
    </div>
  );
}
