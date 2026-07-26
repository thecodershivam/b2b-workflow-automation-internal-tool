import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import type { Client } from "@/types";
import { ChipsInput } from "./ChipsInput";
import {
  useRawJobSearch,
  useRawJobSave,
  useStudioPrefill,
  type RawJob,
} from "@/hooks/useJobSearchStudio";
import {
  Search,
  Building2,
  MapPin,
  ExternalLink,
  Loader2,
  HardHat,
  CheckSquare,
  Square,
  Calendar,
  DollarSign,
  Wifi,
  Briefcase,
  GraduationCap,
  Rocket,
  Linkedin,
  ChevronDown,
  ChevronUp,
  Sparkles,
  UserSearch,
  Info,
  Zap,
} from "lucide-react";

const PLATFORMS = [
  { id: "linkedin", label: "LinkedIn", icon: Linkedin, color: "border-blue-200 bg-blue-50 text-blue-700" },
  { id: "indeed", label: "Indeed", icon: Search, color: "border-orange-200 bg-orange-50 text-orange-700" },
  { id: "naukri", label: "Naukri", icon: Briefcase, color: "border-purple-200 bg-purple-50 text-purple-700" },
{ id: "glassdoor", label: "Glassdoor", icon: Building2, color: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  { id: "wellfound", label: "Wellfound", icon: Rocket, color: "border-rose-200 bg-rose-50 text-rose-700" },
  { id: "remoteok", label: "RemoteOK", icon: Wifi, color: "border-teal-200 bg-teal-50 text-teal-700" },
  { id: "internshala", label: "Internshala", icon: GraduationCap, color: "border-amber-200 bg-amber-50 text-amber-700" },
  { id: "jsearch", label: "JSearch", icon: Zap, color: "border-cyan-200 bg-cyan-50 text-cyan-700" },
] as const;

type PlatformId = (typeof PLATFORMS)[number]["id"];

const WORK_MODES = [
  { id: "any", label: "Any" },
  { id: "remote", label: "Remote" },
  { id: "hybrid", label: "Hybrid" },
  { id: "onsite", label: "Onsite" },
] as const;

function parseStringArray(val?: string | null): string[] {
  if (!val) return [];
  try {
    const parsed = typeof val === "string" ? JSON.parse(val) : val;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function scoreColor(score: number): string {
  if (score >= 70) return "bg-emerald-100 text-emerald-700 border-emerald-200";
  if (score >= 40) return "bg-amber-100 text-amber-700 border-amber-200";
  return "bg-red-100 text-red-700 border-red-200";
}

interface JobSearchStudioPanelProps {
  clientId: string;
  client: Client;
}

export function JobSearchStudioPanel({
  clientId,
  client,
}: JobSearchStudioPanelProps) {
  const { data: prefill } = useStudioPrefill(clientId);

  // Form state
  const [selectedPlatforms, setSelectedPlatforms] = useState<Set<PlatformId>>(
    new Set(["linkedin", "indeed", "glassdoor", "remoteok"]),
  );
  const [keyword, setKeyword] = useState("");
  const [location, setLocation] = useState("");
  const [workMode, setWorkMode] = useState("any");
  const [maxItems, setMaxItems] = useState(50);
  const [exactPhrase, setExactPhrase] = useState(false);
  const [minYears, setMinYears] = useState<number | "">("");
  const [maxYears, setMaxYears] = useState<number | "">("");
  const [excludeCompanies, setExcludeCompanies] = useState<string[]>([]);
  const [excludeKeywords, setExcludeKeywords] = useState<string[]>([]);
  const [scoreResults, setScoreResults] = useState(true);
  const [enrichDMs, setEnrichDMs] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Results state
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [results, setResults] = useState<RawJob[] | null>(null);
  const [platformCounts, setPlatformCounts] = useState<Record<string, number>>({});
  const [activePlatformFilter, setActivePlatformFilter] = useState<string | null>(null);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  const search = useRawJobSearch();
  const save = useRawJobSave();

  // Pre-fill from client profile / prefill endpoint
  useEffect(() => {
    if (prefill) {
      if (!keyword) setKeyword(prefill.keyword || parseStringArray(client.targetRoles)[0] || "");
      if (!location) setLocation(prefill.location || parseStringArray(client.targetLocations)[0] || "");
      if (workMode === "any" && prefill.workMode && prefill.workMode !== "any") setWorkMode(prefill.workMode);
      if (minYears === "" && prefill.minYears != null) setMinYears(prefill.minYears);
      if (maxYears === "" && prefill.maxYears != null) setMaxYears(prefill.maxYears);
      if (excludeCompanies.length === 0 && prefill.excludeCompanies.length > 0) setExcludeCompanies(prefill.excludeCompanies);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const onlyRemoteOK = selectedPlatforms.size === 1 && selectedPlatforms.has("remoteok");

  const togglePlatform = (id: PlatformId) => {
    setSelectedPlatforms((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectAllPlatforms = () => {
    setSelectedPlatforms(new Set(PLATFORMS.map((p) => p.id)));
  };

  const deselectAllPlatforms = () => {
    setSelectedPlatforms(new Set());
  };

  const handleSearch = () => {
    if (!keyword.trim()) {
      toast.error("Enter a job title or keyword");
      return;
    }
    if (selectedPlatforms.size === 0) {
      toast.error("Select at least one platform");
      return;
    }
    setSelectedIds(new Set());
    setResults(null);
    setPlatformCounts({});
    setActivePlatformFilter(null);
    setExpandedIdx(null);

    search.mutate(
      {
        clientId,
        platforms: Array.from(selectedPlatforms),
        keyword: keyword.trim(),
        location: onlyRemoteOK ? undefined : location.trim() || undefined,
        maxItems,
        exactPhrase,
        minYears: minYears !== "" ? minYears : undefined,
        maxYears: maxYears !== "" ? maxYears : undefined,
        workMode: workMode !== "any" ? workMode : undefined,
        excludeCompanies: excludeCompanies.length > 0 ? excludeCompanies : undefined,
        excludeTitleKeywords: excludeKeywords.length > 0 ? excludeKeywords : undefined,
        scoreResults,
      },
      {
        onSuccess: (data) => {
          setResults(data.jobs);
          setPlatformCounts(data.platformCounts);
        },
      },
    );
  };

  const toggleSelect = (idx: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const filteredResults = results
    ? activePlatformFilter
      ? results.filter((j) => j.source === activePlatformFilter)
      : results
    : null;

  const allSelected =
    filteredResults !== null &&
    filteredResults.length > 0 &&
    filteredResults.every((_, i) => {
      const realIdx = results!.indexOf(filteredResults[i]!);
      return selectedIds.has(realIdx);
    });

  const toggleSelectAll = () => {
    if (!filteredResults || !results) return;
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      const ids = new Set<number>();
      filteredResults.forEach((j) => {
        const realIdx = results.indexOf(j);
        if (realIdx >= 0) ids.add(realIdx);
      });
      setSelectedIds(ids);
    }
  };

  const handleSave = () => {
    if (selectedIds.size === 0 || !results) return;
    const selectedJobs = Array.from(selectedIds)
      .map((i) => results[i])
      .filter((j): j is RawJob => j != null);
    save.mutate(
      { clientId, jobs: selectedJobs, enrichDMs },
      {
        onSuccess: (data) => {
          toast.success(
            `Saved ${data.saved} job${data.saved !== 1 ? "s" : ""}${enrichDMs ? " (finding decision makers...)" : ""}`,
          );
          setSelectedIds(new Set());
        },
        onError: (err: Error) => {
          toast.error(err.message || "Failed to save");
        },
      },
    );
  };

  return (
    <div className="flex flex-col lg:flex-row gap-5 min-h-[600px]">
      {/* LEFT — Search form */}
      <div className="w-full lg:w-80 shrink-0 space-y-4">
        <Card className="p-5 space-y-4">
          <div>
            <h2 className="font-display text-xl font-semibold leading-tight">
              Search Studio
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Search multiple platforms. Score, filter & hand-pick the best jobs.
            </p>
          </div>

          {/* Platform picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Platforms
              </Label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={selectAllPlatforms}
                  className="text-[10px] text-amber-600 hover:text-amber-700 font-medium"
                >
                  All
                </button>
                <span className="text-[10px] text-muted-foreground">/</span>
                <button
                  type="button"
                  onClick={deselectAllPlatforms}
                  className="text-[10px] text-muted-foreground hover:text-foreground font-medium"
                >
                  None
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {PLATFORMS.map((p) => {
                const selected = selectedPlatforms.has(p.id);
                const Icon = p.icon;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePlatform(p.id)}
                    className={cn(
                      "rounded-md border px-2.5 py-1.5 text-xs font-medium transition-all text-left flex items-center gap-1.5",
                      selected
                        ? p.color + " shadow-sm"
                        : "border-border bg-secondary/30 text-muted-foreground hover:border-amber-400/60 hover:bg-amber-50/40",
                    )}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Keyword */}
          <div className="space-y-1.5">
            <Label htmlFor="studio-keyword" className="text-xs font-medium">
              Job title / keyword
            </Label>
            <Input
              id="studio-keyword"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="e.g. Product Manager"
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            />
          </div>

          {/* Location */}
          {!onlyRemoteOK ? (
            <div className="space-y-1.5">
              <Label htmlFor="studio-location" className="text-xs font-medium">
                Location
              </Label>
              <Input
                id="studio-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Bangalore, India"
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              />
            </div>
          ) : (
            <div className="rounded-md bg-teal-50 border border-teal-200 px-3 py-2 text-xs text-teal-700">
              RemoteOK is remote-only — no location filter needed.
            </div>
          )}

          {/* Work Mode */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Work mode</Label>
            <div className="flex gap-1">
              {WORK_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setWorkMode(m.id)}
                  className={cn(
                    "flex-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-all",
                    workMode === m.id
                      ? "border-amber-500 bg-amber-50 text-amber-700 shadow-sm"
                      : "border-border bg-secondary/30 text-muted-foreground hover:border-amber-400/60",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {workMode === "remote" ? (
              <p className="text-[10px] text-teal-600 flex items-center gap-1">
                <Wifi className="h-3 w-3" />
                Will search global remote boards (US, UK, EU)
              </p>
            ) : null}
          </div>

          {/* Experience range */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Experience (years)</Label>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={0}
                max={30}
                placeholder="Min"
                value={minYears}
                onChange={(e) =>
                  setMinYears(e.target.value === "" ? "" : parseInt(e.target.value))
                }
                className="w-full"
              />
              <span className="text-xs text-muted-foreground shrink-0">to</span>
              <Input
                type="number"
                min={0}
                max={30}
                placeholder="Max"
                value={maxYears}
                onChange={(e) =>
                  setMaxYears(e.target.value === "" ? "" : parseInt(e.target.value))
                }
                className="w-full"
              />
            </div>
          </div>

          {/* Toggles row */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <Label htmlFor="studio-score" className="text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                <Sparkles className="h-3 w-3 text-amber-500" />
                Score & rank results
              </Label>
              <Switch
                id="studio-score"
                checked={scoreResults}
                onCheckedChange={setScoreResults}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="studio-exact" className="text-xs font-medium cursor-pointer">
                Exact phrase match
              </Label>
              <Switch
                id="studio-exact"
                checked={exactPhrase}
                onCheckedChange={setExactPhrase}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="studio-dms" className="text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                <UserSearch className="h-3 w-3 text-blue-500" />
                Find decision makers on save
              </Label>
              <Switch
                id="studio-dms"
                checked={enrichDMs}
                onCheckedChange={setEnrichDMs}
              />
            </div>
          </div>

          {/* Advanced filters (collapsible) */}
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground font-medium transition-colors w-full"
          >
            {showAdvanced ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            Advanced filters
          </button>

          {showAdvanced ? (
            <div className="space-y-3 pt-1 border-t border-border">
              <div className="space-y-1.5 pt-2">
                <Label className="text-xs font-medium">Exclude companies</Label>
                <ChipsInput
                  values={excludeCompanies}
                  onChange={setExcludeCompanies}
                  placeholder="Add company to block..."
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Exclude title keywords</Label>
                <ChipsInput
                  values={excludeKeywords}
                  onChange={setExcludeKeywords}
                  placeholder="e.g. intern, freelance..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="studio-max" className="text-xs font-medium">
                  Max results per platform
                </Label>
                <Input
                  id="studio-max"
                  type="number"
                  min={5}
                  max={100}
                  value={maxItems}
                  onChange={(e) =>
                    setMaxItems(Math.min(100, Math.max(5, parseInt(e.target.value) || 50)))
                  }
                />
              </div>
            </div>
          ) : null}

          {/* Search button */}
          <Button
            className="w-full bg-amber-500 hover:bg-amber-600 text-white font-medium"
            onClick={handleSearch}
            disabled={search.isPending}
          >
            {search.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Search className="h-4 w-4 mr-2" />
            )}
            {search.isPending
              ? `Searching ${selectedPlatforms.size} platform${selectedPlatforms.size !== 1 ? "s" : ""}...`
              : `Search ${selectedPlatforms.size} platform${selectedPlatforms.size !== 1 ? "s" : ""}`}
          </Button>
        </Card>
      </div>

      {/* RIGHT — Results */}
      <div className="flex-1 min-w-0">
        <Card className="h-full flex flex-col">
          {/* Empty state */}
          {!search.isPending && !search.error && results === null ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-10 text-center">
              <HardHat className="h-10 w-10 text-muted-foreground/40" />
              <div>
                <p className="font-medium text-muted-foreground">
                  Pick platforms and search
                </p>
                <p className="text-sm text-muted-foreground/70 mt-1">
                  {scoreResults
                    ? "Results will be scored & ranked by relevance."
                    : "Raw results — you pick the best."}
                </p>
              </div>
            </div>
          ) : null}

          {/* Loading state */}
          {search.isPending ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-4 p-10 text-center">
              <div className="relative">
                <div className="h-14 w-14 rounded-full border-4 border-amber-100 border-t-amber-500 animate-spin" />
              </div>
              <div>
                <p className="font-medium text-foreground">
                  Searching {selectedPlatforms.size} platform{selectedPlatforms.size !== 1 ? "s" : ""}...
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  This may take 30–90 seconds for multiple platforms.
                </p>
              </div>
            </div>
          ) : null}

          {/* Error state */}
          {search.error && !search.isPending ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-10 text-center">
              <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-4 max-w-md text-left">
                <p className="text-sm font-medium text-destructive mb-1">Search failed</p>
                <p className="text-sm text-muted-foreground">
                  {(search.error as Error).message}
                </p>
              </div>
            </div>
          ) : null}

          {/* Results */}
          {results !== null && !search.isPending ? (
            <>
              {/* Results header with platform filter pills */}
              <div className="px-5 py-3 border-b border-border shrink-0 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium">
                    {results.length === 0
                      ? "No results"
                      : `${results.length} result${results.length !== 1 ? "s" : ""}`}
                  </span>
                  <div className="flex items-center gap-2">
                    {results.length > 0 ? (
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {allSelected ? (
                          <CheckSquare className="h-3.5 w-3.5 text-amber-500" />
                        ) : (
                          <Square className="h-3.5 w-3.5" />
                        )}
                        {allSelected ? "Deselect" : "Select all"}
                      </button>
                    ) : null}
                    {selectedIds.size > 0 ? (
                      <Button
                        size="sm"
                        className="bg-amber-500 hover:bg-amber-600 text-white h-8 text-xs"
                        onClick={handleSave}
                        disabled={save.isPending}
                      >
                        {save.isPending ? (
                          <Loader2 className="h-3 w-3 mr-1.5 animate-spin" />
                        ) : null}
                        Save {selectedIds.size} selected
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Platform filter pills */}
                {Object.keys(platformCounts).length > 1 ? (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActivePlatformFilter(null)}
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-medium border transition-all",
                        activePlatformFilter === null
                          ? "border-amber-500 bg-amber-50 text-amber-700"
                          : "border-border bg-secondary/30 text-muted-foreground hover:border-amber-400/60",
                      )}
                    >
                      All ({results.length})
                    </button>
                    {Object.entries(platformCounts).map(([plat, count]) => {
                      const meta = PLATFORMS.find((p) => p.id === plat);
                      return (
                        <button
                          key={plat}
                          type="button"
                          onClick={() =>
                            setActivePlatformFilter(
                              activePlatformFilter === plat ? null : plat,
                            )
                          }
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-[11px] font-medium border transition-all",
                            activePlatformFilter === plat
                              ? "border-amber-500 bg-amber-50 text-amber-700"
                              : "border-border bg-secondary/30 text-muted-foreground hover:border-amber-400/60",
                          )}
                        >
                          {meta?.label ?? plat} ({count})
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              {/* Job list */}
              {filteredResults && filteredResults.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-2 p-10 text-center">
                  <p className="text-sm text-muted-foreground">
                    No jobs found. Try different keywords or platforms.
                  </p>
                </div>
              ) : null}

              {filteredResults && filteredResults.length > 0 ? (
                <div className="flex-1 overflow-y-auto divide-y divide-border">
                  {filteredResults.map((job) => {
                    const realIdx = results.indexOf(job);
                    const selected = selectedIds.has(realIdx);
                    const isExpanded = expandedIdx === realIdx;
                    const platMeta = PLATFORMS.find((p) => p.id === job.source);

                    return (
                      <div
                        key={realIdx}
                        onClick={() => toggleSelect(realIdx)}
                        className={cn(
                          "flex items-start gap-3 px-5 py-3.5 cursor-pointer transition-colors",
                          selected
                            ? "bg-amber-50 border-l-2 border-l-amber-500"
                            : "hover:bg-secondary/30 border-l-2 border-l-transparent",
                        )}
                      >
                        <div
                          className="mt-0.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Checkbox
                            checked={selected}
                            onCheckedChange={() => toggleSelect(realIdx)}
                            className={cn(
                              "border-border",
                              selected &&
                                "border-amber-500 data-[state=checked]:bg-amber-500",
                            )}
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <p className="font-medium text-sm leading-snug truncate">
                                  {job.jobTitle}
                                </p>
                                {job.matchScore != null ? (
                                  <TooltipProvider>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Badge
                                          variant="outline"
                                          className={cn(
                                            "text-[10px] px-1.5 py-0 h-5 shrink-0 font-semibold",
                                            scoreColor(job.matchScore),
                                          )}
                                        >
                                          {job.matchScore}
                                        </Badge>
                                      </TooltipTrigger>
                                      <TooltipContent
                                        side="top"
                                        className="max-w-xs text-xs"
                                      >
                                        {job.matchReason || "Keyword scoring"}
                                      </TooltipContent>
                                    </Tooltip>
                                  </TooltipProvider>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                  <Building2 className="h-3 w-3 shrink-0" />
                                  {job.company}
                                </span>
                                {job.location ? (
                                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <MapPin className="h-3 w-3 shrink-0" />
                                    {job.location}
                                  </span>
                                ) : null}
                                {job.postedAt ? (
                                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <Calendar className="h-3 w-3 shrink-0" />
                                    {job.postedAt}
                                  </span>
                                ) : null}
                                {platMeta ? (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] px-1.5 py-0 h-4 font-normal"
                                  >
                                    {platMeta.label}
                                  </Badge>
                                ) : null}
                              </div>
                              {job.salaryRange ? (
                                <div className="flex items-center gap-1 mt-0.5 text-xs text-foreground font-medium">
                                  <DollarSign className="h-3 w-3 shrink-0 text-muted-foreground" />
                                  {job.salaryRange}
                                </div>
                              ) : null}

                              {/* Expandable description */}
                              {job.jobDescription ? (
                                <div className="mt-1">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedIdx(isExpanded ? null : realIdx);
                                    }}
                                    className="text-[11px] text-muted-foreground hover:text-foreground transition-colors flex items-center gap-0.5"
                                  >
                                    <Info className="h-3 w-3" />
                                    {isExpanded ? "Hide description" : "Show description"}
                                  </button>
                                  {isExpanded ? (
                                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed whitespace-pre-line">
                                      {job.jobDescription.slice(0, 800)}
                                      {job.jobDescription.length > 800 ? "..." : ""}
                                    </p>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>

                            {job.jobUrl ? (
                              <a
                                href={job.jobUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="shrink-0 inline-flex items-center gap-1 text-xs text-amber-600 hover:text-amber-700 hover:underline font-medium whitespace-nowrap"
                              >
                                View
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
