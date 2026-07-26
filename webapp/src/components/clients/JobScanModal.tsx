import { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { ChipsInput } from "./ChipsInput";
import { useStartScan, useScanRun, type ScanFilters } from "@/hooks/useJobScan";
import { useUpdateClient } from "@/hooks/useClients";
import { useQueryClient } from "@tanstack/react-query";
import type { Client } from "@/types";
import { toast } from "sonner";
import {
  Loader2,
  CheckCircle2,
  XCircle,
  Sparkles,
  Zap,
  Save,
  Filter,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";

const FIXED_PLATFORMS = ["jsearch"];

interface Props {
  client: Client;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onScanComplete?: () => void;
}

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

// Defaults pulled from the client profile. Used to populate the form on open
// and as the "reset" target. We compute these once per render of an open modal.
function defaultsFromClient(client: Client) {
  const years = client.yearsExperience ?? null;
  return {
    titles: parseJsonArray(client.targetRoles),
    titleAliases: [] as string[],
    locations: parseJsonArray(client.targetLocations),
    excludeTitleKeywords: [] as string[],
    excludeCompanies: parseJsonArray(client.blockedCompanies),
    minYears: years !== null ? Math.max(0, years - 2) : 0,
    maxYears: years !== null ? years + 3 : 10,
    minSalaryLpa: client.minSalaryLpa ?? null,
    matchMode: "exact_smart" as "exact_smart" | "loose",
    strictLocation: false,
  };
}

export function JobScanModal({ client, open, onOpenChange, onScanComplete }: Props) {
  const selectedPlatforms = FIXED_PLATFORMS;
  const [maxPerPlatform, setMaxPerPlatform] = useState(15);
  const [postedWithinDays, setPostedWithinDays] = useState(30);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);

  // Filter form state
  const initial = useMemo(() => defaultsFromClient(client), [client]);
  const [titles, setTitles] = useState<string[]>(initial.titles);
  const [titleAliases, setTitleAliases] = useState<string[]>(initial.titleAliases);
  const [locations, setLocations] = useState<string[]>(initial.locations);
  const [excludeKeywords, setExcludeKeywords] = useState<string[]>(initial.excludeTitleKeywords);
  const [excludeCompanies, setExcludeCompanies] = useState<string[]>(initial.excludeCompanies);
  const [minYears, setMinYears] = useState<string>(String(initial.minYears));
  const [maxYears, setMaxYears] = useState<string>(String(initial.maxYears));
  const [minSalary, setMinSalary] = useState<string>(initial.minSalaryLpa != null ? String(initial.minSalaryLpa) : "");
  const [matchMode, setMatchMode] = useState<"exact_smart" | "loose">(initial.matchMode);
  const [strictLocation, setStrictLocation] = useState<boolean>(initial.strictLocation);

  // Reset the form whenever the modal opens for a different client / re-opens.
  useEffect(() => {
    if (!open) return;
    const d = defaultsFromClient(client);
    setTitles(d.titles);
    setTitleAliases(d.titleAliases);
    setLocations(d.locations);
    setExcludeKeywords(d.excludeTitleKeywords);
    setExcludeCompanies(d.excludeCompanies);
    setMinYears(String(d.minYears));
    setMaxYears(String(d.maxYears));
    setMinSalary(d.minSalaryLpa != null ? String(d.minSalaryLpa) : "");
    setMatchMode(d.matchMode);
    setStrictLocation(d.strictLocation);
  }, [open, client]);

  const startScan = useStartScan();
  const updateClient = useUpdateClient();
  const qc = useQueryClient();
  const { data: runData } = useScanRun(activeRunId, open);

  useEffect(() => {
    if (runData?.status === "done") {
      qc.invalidateQueries({ queryKey: ["jobs"] });
      onScanComplete?.();
    }
  }, [runData?.status, qc, onScanComplete]);

  const parsedMinYears = minYears === "" ? null : Number.parseInt(minYears, 10);
  const parsedMaxYears = maxYears === "" ? null : Number.parseInt(maxYears, 10);
  const parsedMinSalary = minSalary === "" ? null : Number.parseFloat(minSalary);

  const buildFilters = (): ScanFilters => ({
    titles: titles.length > 0 ? titles : undefined,
    titleAliases: titleAliases.length > 0 ? titleAliases : undefined,
    matchMode,
    locations: locations.length > 0 ? locations : undefined,
    excludeTitleKeywords: excludeKeywords.length > 0 ? excludeKeywords : undefined,
    excludeCompanies: excludeCompanies.length > 0 ? excludeCompanies : undefined,
    minYears: Number.isFinite(parsedMinYears as number) ? parsedMinYears : null,
    maxYears: Number.isFinite(parsedMaxYears as number) ? parsedMaxYears : null,
    minSalaryLpa: Number.isFinite(parsedMinSalary as number) ? parsedMinSalary : null,
    strictLocation,
  });

  const handleLaunch = async () => {
    if (titles.length === 0) {
      toast.error("Add at least one job title to match");
      return;
    }
    try {
      const result = await startScan.mutateAsync({
        clientId: client.id,
        platforms: selectedPlatforms,
        maxPerPlatform,
        postedWithinDays,
        filters: buildFilters(),
      });
      setActiveRunId(result.runId);
    } catch (err) {
      toast.error((err as Error).message ?? "Failed to start scan");
    }
  };

  const handleSaveAsDefault = async () => {
    try {
      // We don't persist exclude-title-keywords or min/max years range on the
      // client today; those remain per-scan only.
      await updateClient.mutateAsync({
        id: client.id,
        targetRoles: titles,
        targetLocations: locations,
        blockedCompanies: excludeCompanies,
        ...(parsedMinSalary != null ? { minSalaryLpa: parsedMinSalary } : {}),
      });
      toast.success("Saved as default for this client");
    } catch (err) {
      toast.error((err as Error).message ?? "Failed to save defaults");
    }
  };

  const handleResetFilters = () => {
    const d = defaultsFromClient(client);
    setTitles(d.titles);
    setTitleAliases(d.titleAliases);
    setLocations(d.locations);
    setExcludeKeywords(d.excludeTitleKeywords);
    setExcludeCompanies(d.excludeCompanies);
    setMinYears(String(d.minYears));
    setMaxYears(String(d.maxYears));
    setMinSalary(d.minSalaryLpa != null ? String(d.minSalaryLpa) : "");
    setMatchMode(d.matchMode);
    setStrictLocation(d.strictLocation);
    toast.message("Filters reset to client defaults");
  };

  const handleClose = () => {
    if (runData?.status === "running") return;
    setActiveRunId(null);
    onOpenChange(false);
  };

  const isRunning = runData?.status === "running" || startScan.isPending;
  const isDone = runData?.status === "done";
  const isFailed = runData?.status === "failed";
  const hasStarted = !!activeRunId;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl flex items-center gap-2">
            <Zap className="h-6 w-6 text-primary" />
            Scan Jobs
          </DialogTitle>
          <p className="text-sm text-muted-foreground">
            Scrape live listings for <span className="font-medium text-foreground">{client.fullName}</span>, AI-score, enrich with decision makers.
          </p>
        </DialogHeader>

        {!hasStarted ? (
          <div className="space-y-6">
            {/* Filters section */}
            <div className="rounded-xl border border-primary/20 bg-primary/[0.03] p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  <Filter className="h-3.5 w-3.5 text-primary" />
                  Scan filters
                </div>
                <Button variant="ghost" size="sm" onClick={handleResetFilters} className="h-7 text-[11px] text-muted-foreground">
                  <RotateCcw className="h-3 w-3 mr-1" />
                  Reset to defaults
                </Button>
              </div>

              {/* Titles + match mode */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-muted-foreground">
                  Job titles to match <span className="text-destructive">*</span>
                </label>
                <ChipsInput
                  values={titles}
                  onChange={setTitles}
                  placeholder="e.g. Business Analyst — press Enter"
                />
                <div className="flex gap-2 pt-1">
                  {([
                    { id: "exact_smart", label: "Exact + smart variants", desc: "matches 'Sr. BA II'" },
                    { id: "loose", label: "Loose", desc: "all words present" },
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setMatchMode(m.id)}
                      className={cn(
                        "flex-1 text-left py-1.5 px-2.5 rounded-md text-[11px] border transition-all",
                        matchMode === m.id
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:border-primary/40",
                      )}
                    >
                      <div className="font-medium">{m.label}</div>
                      <div className="text-[10px] opacity-70">{m.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Aliases */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-muted-foreground">
                  Title aliases <span className="opacity-60">(optional — abbreviations / variants)</span>
                </label>
                <ChipsInput
                  values={titleAliases}
                  onChange={setTitleAliases}
                  placeholder="e.g. BA, Biz Analyst"
                />
              </div>

              {/* Locations */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-muted-foreground">Locations</label>
                <ChipsInput
                  values={locations}
                  onChange={setLocations}
                  placeholder="e.g. Bangalore, Remote"
                />
                <button
                  onClick={() => setStrictLocation((v) => !v)}
                  className={cn(
                    "w-full text-left py-1.5 px-2.5 rounded-md text-[11px] border transition-all mt-1",
                    strictLocation
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:border-primary/40",
                  )}
                >
                  <div className="font-medium">
                    Strict location match {strictLocation ? "· on" : "· off"}
                  </div>
                  <div className="text-[10px] opacity-70">
                    Only show jobs in my target locations (remote still included)
                  </div>
                </button>
              </div>

              {/* Experience + Salary */}
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-muted-foreground">Min years</label>
                  <Input
                    type="number"
                    min={0}
                    max={40}
                    value={minYears}
                    onChange={(e) => setMinYears(e.target.value)}
                    className="h-9"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-muted-foreground">Max years</label>
                  <Input
                    type="number"
                    min={0}
                    max={40}
                    value={maxYears}
                    onChange={(e) => setMaxYears(e.target.value)}
                    className="h-9"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-muted-foreground">Min salary (LPA)</label>
                  <Input
                    type="number"
                    min={0}
                    step={0.5}
                    value={minSalary}
                    onChange={(e) => setMinSalary(e.target.value)}
                    placeholder="optional"
                    className="h-9"
                  />
                </div>
              </div>

              {/* Exclude keywords */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-muted-foreground">
                  Exclude title keywords <span className="opacity-60">(reject if title contains any)</span>
                </label>
                <ChipsInput
                  values={excludeKeywords}
                  onChange={setExcludeKeywords}
                  placeholder="e.g. Data, HR, Marketing"
                />
              </div>

              {/* Exclude companies */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-muted-foreground">Exclude companies</label>
                <ChipsInput
                  values={excludeCompanies}
                  onChange={setExcludeCompanies}
                  placeholder="e.g. Accenture, TCS"
                />
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={handleSaveAsDefault}
                disabled={updateClient.isPending}
                className="w-full"
              >
                {updateClient.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5 mr-1.5" />
                )}
                Save as default for {client.fullName}
              </Button>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  Max results
                </div>
                <span className="text-sm font-semibold text-primary">{maxPerPlatform} jobs</span>
              </div>
              <Slider
                value={[maxPerPlatform]}
                onValueChange={(v: number[]) => setMaxPerPlatform(v[0])}
                min={5}
                max={30}
                step={5}
                className="w-full"
              />
              <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                <span>5 (fast)</span>
                <span>30 (thorough)</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  Posted within
                </div>
                <span className="text-sm font-semibold text-primary">{postedWithinDays} days</span>
              </div>
              <div className="flex gap-2">
                {[7, 14, 30, 60, 90].map((d) => (
                  <button
                    key={d}
                    onClick={() => setPostedWithinDays(d)}
                    className={cn(
                      "flex-1 py-1.5 rounded-md text-xs font-medium border transition-all",
                      postedWithinDays === d
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border text-muted-foreground hover:border-primary/40",
                    )}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg bg-secondary/50 border border-border p-3 text-xs text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 inline mr-1.5 text-primary" />
              Will scan ~{maxPerPlatform} listings, drop anything that
              doesn't match your title filter, then AI-score the rest.
            </div>

            <Button
              className="w-full"
              size="lg"
              onClick={handleLaunch}
              disabled={startScan.isPending || titles.length === 0}
            >
              {startScan.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Launching…
                </>
              ) : (
                <>
                  <Zap className="h-4 w-4 mr-2" />
                  Launch scan
                </>
              )}
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            {isRunning ? (
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-6 text-center">
                <div className="relative mx-auto mb-4 h-14 w-14">
                  <div className="absolute inset-0 rounded-full border-4 border-primary/20" />
                  <div className="absolute inset-0 rounded-full border-4 border-primary border-t-transparent animate-spin" />
                  <Sparkles className="absolute inset-0 m-auto h-5 w-5 text-primary" />
                </div>
                <div className="font-display text-2xl mb-1">Scanning live jobs…</div>
                <p className="text-sm text-muted-foreground">
                  Scraping job boards · title gate · AI scoring · contacts
                </p>
                {(runData?.rawCount ?? 0) > 0 ? (
                  <div className="mt-3 text-sm font-medium text-primary">
                    {runData?.rawCount} listings collected so far
                  </div>
                ) : null}
              </div>
            ) : isDone ? (
              <div className="rounded-xl border border-green-200 bg-green-50 p-6 text-center">
                <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto mb-3" />
                <div className="font-display text-3xl mb-1">{runData?.savedCount ?? 0} new roles</div>
                <p className="text-sm text-muted-foreground">
                  Found from {runData?.rawCount ?? 0} raw listings · title-filtered · AI-scored · DMs enriched
                </p>
              </div>
            ) : isFailed ? (
              <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-6 text-center">
                <XCircle className="h-12 w-12 text-destructive mx-auto mb-3" />
                <div className="font-display text-2xl mb-1">Scan failed</div>
                <p className="text-xs text-muted-foreground font-mono mt-2 break-all">
                  {runData?.error ?? "Unknown error"}
                </p>
              </div>
            ) : null}

            {(isDone || isFailed) ? (
              <Button
                className="w-full"
                variant={isDone ? "default" : "outline"}
                onClick={() => {
                  setActiveRunId(null);
                  onOpenChange(false);
                }}
              >
                {isDone ? "View results" : "Close"}
              </Button>
            ) : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
