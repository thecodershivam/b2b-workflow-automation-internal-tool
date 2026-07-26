import { useMemo, useState } from "react";
import { Briefcase, ExternalLink, MapPin, ChevronDown, ChevronUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PublicDashboardOutreach } from "@/hooks/usePublicDashboard";

interface Props {
  outreaches: PublicDashboardOutreach[];
}

interface DayGroup {
  dateKey: string;
  label: string;
  dayName: string;
  rows: PublicDashboardOutreach[];
}

function formatDay(date: Date): { label: string; dayName: string } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  let label: string;
  if (d.getTime() === today.getTime()) label = "Today";
  else if (d.getTime() === yesterday.getTime()) label = "Yesterday";
  else
    label = date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: d.getFullYear() === now.getFullYear() ? undefined : "numeric",
    });

  const dayName = date.toLocaleDateString("en-US", { weekday: "long" });
  return { label, dayName };
}

export function JobsAppliedByDay({ outreaches }: Props) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const groups = useMemo<DayGroup[]>(() => {
    const applied = outreaches.filter((o) => o.sentAt);
    const byDate = new Map<string, PublicDashboardOutreach[]>();

    for (const o of applied) {
      if (!o.sentAt) continue;
      const d = new Date(o.sentAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const arr = byDate.get(key) ?? [];
      arr.push(o);
      byDate.set(key, arr);
    }

    const result: DayGroup[] = [];
    for (const [key, rows] of byDate.entries()) {
      const sorted = [...rows].sort(
        (a, b) => new Date(b.sentAt ?? 0).getTime() - new Date(a.sentAt ?? 0).getTime(),
      );
      const sampleDate = new Date(sorted[0].sentAt as string);
      const { label, dayName } = formatDay(sampleDate);
      result.push({ dateKey: key, label, dayName, rows: sorted });
    }

    result.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    return result;
  }, [outreaches]);

  const totalApplied = useMemo(
    () => groups.reduce((sum, g) => sum + g.rows.length, 0),
    [groups],
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-1">
            Job openings · day-wise
          </div>
          <div className="text-lg sm:text-xl tracking-tight font-semibold text-slate-900 flex items-center gap-2">
            <Briefcase className="h-5 w-5 text-blue-600" />
            Jobs we&apos;re applying for
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Every company we&apos;ve emailed a decision-maker at, grouped by the day it
            was sent.
          </p>
        </div>
        <Badge
          variant="outline"
          className="border-blue-200 bg-blue-50 text-blue-700 text-xs shrink-0"
        >
          {totalApplied} applied
        </Badge>
      </div>

      {groups.length === 0 ? (
        <div className="px-5 py-12 text-center text-sm text-slate-500">
          No applications sent yet. As soon as outreach goes out, it&apos;ll show up here.
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {groups.map((g, idx) => {
            const isOpen = expanded[g.dateKey] ?? idx === 0;
            return (
              <div key={g.dateKey}>
                <button
                  type="button"
                  onClick={() =>
                    setExpanded((prev) => ({ ...prev, [g.dateKey]: !isOpen }))
                  }
                  className={cn(
                    "w-full px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-3",
                    "hover:bg-slate-50 transition text-left",
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center text-xs font-semibold shrink-0">
                      {g.rows.length}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {g.label}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {g.dayName} ·{" "}
                        {g.rows.length === 1 ? "1 application" : `${g.rows.length} applications`}
                      </div>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {isOpen ? (
                  <div className="bg-slate-50/60 divide-y divide-slate-200">
                    {g.rows.map((o) => (
                      <JobRow key={o.id} outreach={o} />
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function JobRow({ outreach: o }: { outreach: PublicDashboardOutreach }) {
  const jobTitle = o.jobMatch?.jobTitle ?? o.subject ?? null;
  const company = o.jobMatch?.company ?? o.targetCompany ?? "—";
  const location = o.jobMatch?.location ?? null;
  const jobUrl = o.jobMatch?.jobUrl ?? null;
  const replied = !!o.repliedAt;

  return (
    <div className="px-4 sm:px-6 py-3 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-semibold text-slate-900 truncate">{company}</span>
          {replied ? (
            <Badge
              variant="outline"
              className="text-[10px] border-emerald-200 bg-emerald-50 text-emerald-700"
            >
              Replied
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="text-[10px] border-amber-200 bg-amber-50 text-amber-700"
            >
              Awaiting reply
            </Badge>
          )}
          {o.followUpNumber > 0 ? (
            <Badge variant="outline" className="text-[10px]">
              Follow-up #{o.followUpNumber}
            </Badge>
          ) : null}
        </div>
        <div className="text-xs sm:text-sm text-slate-600 mt-1 truncate">
          {jobTitle ? <span className="font-medium">{jobTitle}</span> : null}
          {jobTitle && o.targetName ? <span className="text-slate-400"> · </span> : null}
          {o.targetName ? (
            <span>
              to {o.targetName}
              {o.targetTitle ? `, ${o.targetTitle}` : ""}
            </span>
          ) : null}
        </div>
        {location ? (
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
            <MapPin className="h-3 w-3" />
            {location}
          </div>
        ) : null}
      </div>
      {jobUrl ? (
        <Button
          asChild
          size="sm"
          variant="outline"
          className="shrink-0 border-blue-200 text-blue-700 hover:bg-blue-50 hover:text-blue-800"
        >
          <a href={jobUrl} target="_blank" rel="noopener noreferrer">
            View job
            <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
          </a>
        </Button>
      ) : null}
    </div>
  );
}
