import { useState } from "react";
import { Link } from "react-router-dom";
import { useJobs } from "@/hooks/useJobs";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group";
import { Building2, MapPin, Search, ArrowUpRight } from "lucide-react";

const jobStatuses = [
  { value: "", label: "All" },
  { value: "new", label: "New" },
  { value: "shortlisted", label: "Shortlisted" },
  { value: "applied", label: "Applied" },
  { value: "interviewing", label: "Interviewing" },
  { value: "offer", label: "Offer" },
];

export default function JobsList() {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const { data: jobs, isPending } = useJobs({ status: status || undefined });

  const filtered = (jobs ?? []).filter((j) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      j.jobTitle.toLowerCase().includes(s) ||
      j.company.toLowerCase().includes(s) ||
      (j.client?.fullName ?? "").toLowerCase().includes(s)
    );
  });

  return (
    <div>
      <PageHeader
        eyebrow="Pipeline"
        title="All matched jobs"
        subtitle="Every role the matching engine has surfaced across all clients."
      />

      <div className="px-6 lg:px-10 py-6 space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search role, company, client…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-10"
            />
          </div>
          <ToggleGroup
            type="single"
            value={status}
            onValueChange={(v) => setStatus(v ?? "")}
            className="bg-secondary/50 p-1 rounded-lg"
          >
            {jobStatuses.map((s) => (
              <ToggleGroupItem key={s.value} value={s.value} className="text-xs h-8 px-3 rounded-md">
                {s.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <Card className="overflow-hidden">
          <div className="divide-y divide-border">
            {filtered.map((job) => (
              <Link
                key={job.id}
                to={`/clients/${job.clientId}?tab=jobs`}
                className="flex items-center gap-4 px-5 py-3 hover:bg-secondary/30 transition-colors"
              >
                <div className="w-12 text-center shrink-0">
                  <div className="font-display text-2xl text-primary leading-none">
                    {job.matchScore ?? "-"}
                  </div>
                  <div className="text-[9px] uppercase tracking-widest text-muted-foreground mt-1">
                    Match
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{job.jobTitle}</div>
                  <div className="text-xs text-muted-foreground flex items-center gap-3 mt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="h-3 w-3" />
                      {job.company}
                    </span>
                    {job.location ? (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {job.location}
                      </span>
                    ) : null}
                    {job.salaryRange ? (
                      <span className="text-foreground">{job.salaryRange}</span>
                    ) : null}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-medium">{job.client?.fullName}</div>
                  <div className="text-[10px] text-muted-foreground capitalize">
                    {job.status.replace("_", " ")}
                  </div>
                </div>
                <Badge variant="outline" className="text-[10px]">
                  {job.outreachCount ?? 0} outreach
                </Badge>
                <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            ))}
            {!isPending && filtered.length === 0 ? (
              <div className="px-5 py-12 text-center text-sm text-muted-foreground">
                No jobs yet. Open a client and run the matching engine.
              </div>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
