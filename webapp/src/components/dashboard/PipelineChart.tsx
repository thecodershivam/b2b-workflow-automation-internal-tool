import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { PublicDashboardOutreach } from "@/hooks/usePublicDashboard";

interface PipelineChartProps {
  outreaches: PublicDashboardOutreach[];
}

type Range = "7" | "14" | "30";

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function fmtShortDate(d: Date) {
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function PipelineChart({ outreaches }: PipelineChartProps) {
  const [range, setRange] = useState<Range>("14");

  const data = useMemo(() => {
    const days = parseInt(range, 10);
    const today = startOfDay(new Date());
    const buckets: { label: string; key: string; sent: number; replies: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      buckets.push({
        label: fmtShortDate(d),
        key: d.toISOString().slice(0, 10),
        sent: 0,
        replies: 0,
      });
    }
    const idx = new Map(buckets.map((b, i) => [b.key, i]));

    for (const o of outreaches) {
      if (o.sentAt) {
        const k = startOfDay(new Date(o.sentAt)).toISOString().slice(0, 10);
        const i = idx.get(k);
        if (i !== undefined) buckets[i].sent += 1;
      }
      if (o.repliedAt) {
        const k = startOfDay(new Date(o.repliedAt)).toISOString().slice(0, 10);
        const i = idx.get(k);
        if (i !== undefined) buckets[i].replies += 1;
      }
    }
    return buckets;
  }, [outreaches, range]);

  const totalSent = data.reduce((s, d) => s + d.sent, 0);
  const totalReplies = data.reduce((s, d) => s + d.replies, 0);

  return (
    <Card className="p-5 lg:p-6">
      <div className="flex items-start justify-between gap-3 mb-5 flex-wrap">
        <div>
          <div className="text-[10px] uppercase tracking-[0.18em] font-semibold text-muted-foreground">
            Outreach pipeline
          </div>
          <h2 className="font-display text-2xl lg:text-3xl mt-1">Day-wise activity</h2>
          <div className="text-xs text-muted-foreground mt-1">
            {totalSent} sent · {totalReplies} replied · last {range} days
          </div>
        </div>
        <Tabs value={range} onValueChange={(v) => setRange(v as Range)}>
          <TabsList className="h-8">
            <TabsTrigger value="7" className="text-xs px-3">7d</TabsTrigger>
            <TabsTrigger value="14" className="text-xs px-3">14d</TabsTrigger>
            <TabsTrigger value="30" className="text-xs px-3">30d</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10 }}
              stroke="hsl(var(--muted-foreground))"
              tickLine={false}
              axisLine={false}
              interval={range === "30" ? 3 : 0}
            />
            <YAxis
              tick={{ fontSize: 10 }}
              stroke="hsl(var(--muted-foreground))"
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ fill: "hsl(var(--muted))", opacity: 0.3 }}
              contentStyle={{
                background: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "8px",
                fontSize: "12px",
              }}
            />
            <Bar dataKey="sent" fill="hsl(221 83% 55%)" radius={[4, 4, 0, 0]} name="Sent" />
            <Bar dataKey="replies" fill="hsl(142 70% 45%)" radius={[4, 4, 0, 0]} name="Replies" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="flex items-center gap-4 mt-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[hsl(221_83%_55%)]" />
          Emails sent
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[hsl(142_70%_45%)]" />
          Replies received
        </div>
      </div>
    </Card>
  );
}
