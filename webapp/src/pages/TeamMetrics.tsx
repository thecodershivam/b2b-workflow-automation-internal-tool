import { useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useTeamMetrics } from "@/hooks/useTeamMetrics";
import type { EmployeeMetrics, TeamMetricsRange } from "@/types";
import {
  Send,
  Briefcase,
  FileText,
  Linkedin,
  Activity,
  Users,
  Loader2,
} from "lucide-react";

const ACTION_LABELS: Record<string, string> = {
  outreach_sent: "Emails",
  job_added: "Jobs added",
  jobs_found: "Jobs scanned",
  cv_generated: "CVs",
  linkedin_audit: "LinkedIn",
  dm_enriched: "DMs",
  linkedin_task: "LI tasks",
  cadence_applied: "Cadences",
  client_created: "Clients",
  weekly_report: "Reports",
  reply_received: "Replies",
};

// The ~6 most meaningful action keys to surface per employee row.
const ROW_KEYS = [
  "outreach_sent",
  "job_added",
  "cv_generated",
  "linkedin_audit",
  "dm_enriched",
  "reply_received",
];

export default function TeamMetrics() {
  const [range, setRange] = useState<TeamMetricsRange>("7d");
  const { data, isPending } = useTeamMetrics(range);

  const totals = data?.totals ?? {};
  const employees = data?.employees ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Admin"
        title="Team metrics"
        subtitle="Output per team member across outreach, jobs, CVs and LinkedIn."
        actions={
          <ToggleGroup
            type="single"
            value={range}
            onValueChange={(v) => v && setRange(v as TeamMetricsRange)}
            className="bg-secondary/50 rounded-lg p-1"
          >
            <ToggleGroupItem value="today" className="text-xs h-8 px-3 rounded-md">
              Today
            </ToggleGroupItem>
            <ToggleGroupItem value="7d" className="text-xs h-8 px-3 rounded-md">
              7 days
            </ToggleGroupItem>
            <ToggleGroupItem value="30d" className="text-xs h-8 px-3 rounded-md">
              30 days
            </ToggleGroupItem>
          </ToggleGroup>
        }
      />

      <div className="px-6 lg:px-10 py-8 space-y-8">
        {/* Team totals */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <StatTile label="Emails sent" value={totals.outreach_sent ?? 0} icon={Send} accent />
          <StatTile label="Jobs added" value={totals.job_added ?? 0} icon={Briefcase} />
          <StatTile label="CVs generated" value={totals.cv_generated ?? 0} icon={FileText} />
          <StatTile label="LinkedIn audits" value={totals.linkedin_audit ?? 0} icon={Linkedin} />
          <StatTile label="Total actions" value={totals.total ?? 0} icon={Activity} accent />
        </div>

        {/* Per-employee table */}
        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl">By team member</h2>
              <p className="text-xs text-muted-foreground mt-1">
                {employees.length} member{employees.length === 1 ? "" : "s"} · sorted by total output
              </p>
            </div>
          </div>

          {isPending ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-12 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading metrics…
            </div>
          ) : employees.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-muted-foreground">
              No team activity in this range yet.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {employees.map((emp) => (
                <EmployeeRow key={emp.id} emp={emp} />
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function EmployeeRow({ emp }: { emp: EmployeeMetrics }) {
  return (
    <div className="px-5 py-4 flex items-start gap-4 hover:bg-secondary/20 transition-colors flex-wrap">
      <div className="h-9 w-9 rounded-full bg-primary/15 text-primary flex items-center justify-center text-sm font-semibold shrink-0">
        {emp.name.slice(0, 1).toUpperCase()}
      </div>
      <div className="flex-1 min-w-[12rem]">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium">{emp.name}</span>
          <Badge variant={emp.role === "admin" ? "default" : "outline"} className="text-[10px]">
            {emp.role}
          </Badge>
        </div>
        <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
          <Users className="h-3 w-3" />
          {emp.assignedClients} client{emp.assignedClients === 1 ? "" : "s"}
        </div>
      </div>

      <div className="flex items-center gap-5 flex-wrap">
        {ROW_KEYS.map((key) => (
          <ActionStat key={key} label={ACTION_LABELS[key] ?? key} value={emp.actions[key] ?? 0} />
        ))}
      </div>

      <div className="ml-auto text-right shrink-0 pl-4">
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Total</div>
        <div className="font-display text-3xl text-primary">{emp.actions.total ?? 0}</div>
      </div>
    </div>
  );
}

function ActionStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="text-center min-w-[3rem]">
      <div className="font-display text-xl tabular-nums">{value}</div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
    </div>
  );
}

function StatTile({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  accent?: boolean;
}) {
  return (
    <Card className={`p-5 transition-all ${accent ? "border-primary/30 bg-primary/5" : ""}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-medium">
          {label}
        </div>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="font-display text-4xl">{value}</div>
    </Card>
  );
}
