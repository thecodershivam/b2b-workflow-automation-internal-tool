import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { ChipInput } from "@/components/ui/chip-input";
import { MultiLocationCombobox } from "@/components/ui/location-combobox";
import { JOB_TITLE_SUGGESTIONS, INDUSTRY_SUGGESTIONS } from "@/lib/suggestions";
import type { Client } from "@/types";
import { useUpdateClient } from "@/hooks/useClients";
import { useFillPreferencesFromCv } from "@/hooks/useCv";
import { toast } from "sonner";
import { GmailConnectionCard } from "./GmailConnectionCard";
import { Save, Sparkles, Loader2, ChevronRight, Crown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSession } from "@/lib/auth-client";

function parseList(s?: string | null): string[] {
  if (!s) return [];
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

const WORK_MODES = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "Onsite" },
] as const;

const EMPLOYMENT_TYPES = [
  { value: "full-time", label: "Full-time" },
  { value: "part-time", label: "Part-time" },
  { value: "contract", label: "Contract" },
] as const;

const SENIORITY_LEVELS = [
  { value: "entry", label: "Entry" },
  { value: "mid", label: "Mid" },
  { value: "senior", label: "Senior" },
  { value: "staff", label: "Staff" },
  { value: "principal", label: "Principal" },
] as const;

export function PreferencesPanel({ client }: { client: Client }) {
  const update = useUpdateClient();
  const fillFromCv = useFillPreferencesFromCv();
  const { data: session } = useSession();
  const userRole = (session?.user as Record<string, unknown> | undefined)?.role;
  const isCsmOrAdmin = userRole === "admin" || userRole === "csm";
  const [tierSectionOpen, setTierSectionOpen] = useState(false);
  const [tier, setTier] = useState<string>(client.tier ?? "standard");

  const handleTierChange = async (newTier: "standard" | "premium") => {
    setTier(newTier);
    await update.mutateAsync({ id: client.id, tier: newTier });
    toast.success(
      newTier === "premium"
        ? "Client upgraded to Premium tier"
        : "Client set to Standard tier"
    );
  };

  const [targetRoles, setTargetRoles] = useState<string[]>(parseList(client.targetRoles));
  const [targetCompanies, setTargetCompanies] = useState<string[]>(parseList(client.targetCompanies));
  const [blockedCompanies, setBlockedCompanies] = useState<string[]>(parseList(client.blockedCompanies));
  const [targetLocations, setTargetLocations] = useState<string[]>(parseList(client.targetLocations));
  const [skills, setSkills] = useState<string[]>(parseList(client.skills));
  const [targetIndustries, setTargetIndustries] = useState<string[]>(parseList(client.targetIndustries));
  const [workMode, setWorkMode] = useState(client.workMode ?? "");
  const [employmentType, setEmploymentType] = useState<string[]>(parseList(client.employmentType));
  const [seniority, setSeniority] = useState(client.seniority ?? "");
  const [minSalary, setMinSalary] = useState(client.minSalaryLpa ?? 0);
  const [noticePeriod, setNoticePeriod] = useState(client.noticePeriod ?? "");
  const [notes, setNotes] = useState(client.notes ?? "");
  const [gmailEmail, setGmailEmail] = useState(client.gmailEmail ?? "");
  const [whatsapp, setWhatsapp] = useState(client.whatsapp ?? "");

  const handleSave = async () => {
    await update.mutateAsync({
      id: client.id,
      targetRoles,
      targetIndustries,
      targetLocations,
      targetCompanies,
      blockedCompanies,
      skills,
      employmentType,
      seniority: seniority || undefined,
      minSalaryLpa: minSalary || undefined,
      maxSalaryLpa: undefined,
      workMode: workMode || undefined,
      noticePeriod: noticePeriod || undefined,
      notes,
      gmailEmail: gmailEmail || undefined,
      whatsapp: whatsapp || undefined,
    });
    toast.success("Preferences saved");
  };

  const handleAutoFill = async () => {
    try {
      const suggestions = await fillFromCv.mutateAsync(client.id);
      if (suggestions.targetRoles?.length) setTargetRoles(suggestions.targetRoles);
      if (suggestions.targetIndustries?.length) setTargetIndustries(suggestions.targetIndustries);
      if (suggestions.targetLocations?.length) setTargetLocations(suggestions.targetLocations);
      if (suggestions.skills?.length) setSkills(suggestions.skills);
      if (suggestions.blockedCompanies?.length) setBlockedCompanies(suggestions.blockedCompanies);
      if (suggestions.employmentType?.length) setEmploymentType(suggestions.employmentType);
      if (suggestions.seniority) setSeniority(suggestions.seniority);
      if (suggestions.workMode) setWorkMode(suggestions.workMode);
      toast.success("Preferences filled from CV - review and save");
    } catch (err) {
      toast.error((err as Error).message ?? "Failed to auto-fill");
    }
  };

  const toggleEmploymentType = (val: string) => {
    setEmploymentType((prev) =>
      prev.includes(val) ? prev.filter((v) => v !== val) : [...prev, val]
    );
  };

  const salaryLabel = minSalary === 0 ? "Any, show me everything" : `₹${minSalary} LPA+`;

  return (
    <div className="space-y-6">
      {/* Job Preferences Card */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="font-display text-2xl">Job preferences</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Fuels job matching, CV variants, and outreach personalization.
            </p>
          </div>
          {client.parsedCv ? (
            <Button
              variant="outline"
              size="sm"
              onClick={handleAutoFill}
              disabled={fillFromCv.isPending}
            >
              {fillFromCv.isPending ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              )}
              {fillFromCv.isPending ? "Analyzing CV…" : "Auto-fill from CV"}
            </Button>
          ) : null}
        </div>

        <div className="divide-y divide-border">
          {/* Desired titles */}
          <Row label="Desired titles" hint="Tap Add or press Enter / comma">
            <ChipInput
              value={targetRoles}
              onChange={setTargetRoles}
              placeholder="Add a title"
              suggestions={JOB_TITLE_SUGGESTIONS}
            />
          </Row>

          {/* Target companies */}
          <Row label="Target companies">
            <ChipInput
              value={targetCompanies}
              onChange={setTargetCompanies}
              placeholder="Add a company"
            />
          </Row>

          {/* Blocked companies */}
          <Row label="Blocked companies">
            <ChipInput
              value={blockedCompanies}
              onChange={setBlockedCompanies}
              placeholder="Add a company"
            />
          </Row>

          {/* Locations */}
          <Row label="Locations" hint="Search global cities and countries">
            <MultiLocationCombobox
              value={targetLocations}
              onChange={setTargetLocations}
              placeholder="Search any city or country worldwide"
            />
          </Row>

          {/* Skills */}
          <Row label="Skills" hint="Tap Add or press Enter / comma">
            <ChipInput
              value={skills}
              onChange={setSkills}
              placeholder="Add a skill"
            />
          </Row>

          {/* Work mode */}
          <Row label="Work mode" hint="Select one or more">
            <div>
              <div className="flex flex-wrap gap-2">
                {WORK_MODES.map((wm) => (
                  <button
                    key={wm.value}
                    onClick={() => setWorkMode(workMode === wm.value ? "" : wm.value)}
                    className={cn(
                      "px-4 py-1.5 rounded-md text-sm font-medium border transition-all",
                      workMode === wm.value
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border text-muted-foreground hover:border-primary/40"
                    )}
                  >
                    {wm.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2 mt-2">
                <button
                  onClick={() => setWorkMode("any")}
                  className={cn(
                    "text-xs underline underline-offset-2",
                    workMode === "any" ? "text-primary font-medium" : "text-muted-foreground"
                  )}
                >
                  Any
                </button>
                <span className="text-muted-foreground text-xs">·</span>
                <button
                  onClick={() => setWorkMode("")}
                  className="text-xs text-muted-foreground underline underline-offset-2"
                >
                  Clear
                </button>
              </div>
            </div>
          </Row>

          {/* Employment type */}
          <Row label="Employment type">
            <div className="flex flex-wrap gap-2">
              {EMPLOYMENT_TYPES.map((et) => (
                <button
                  key={et.value}
                  onClick={() => toggleEmploymentType(et.value)}
                  className={cn(
                    "px-4 py-1.5 rounded-md text-sm font-medium border transition-all",
                    employmentType.includes(et.value)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border text-muted-foreground hover:border-primary/40"
                  )}
                >
                  {et.label}
                </button>
              ))}
            </div>
          </Row>

          {/* Seniority */}
          <Row label="Seniority">
            <div className="flex flex-wrap gap-2">
              {SENIORITY_LEVELS.map((sl) => (
                <button
                  key={sl.value}
                  onClick={() => setSeniority(seniority === sl.value ? "" : sl.value)}
                  className={cn(
                    "px-4 py-1.5 rounded-md text-sm font-medium border transition-all",
                    seniority === sl.value
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border text-muted-foreground hover:border-primary/40"
                  )}
                >
                  {sl.label}
                </button>
              ))}
            </div>
          </Row>

          {/* Salary range */}
          <Row label="Salary range" hint="Annual, auto-detected from your profile location">
            <div>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                    Minimum salary
                  </div>
                  <div className="text-sm font-medium">{salaryLabel}</div>
                </div>
                <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  Currency
                  <span className="border rounded px-2 py-0.5 text-xs font-medium bg-background">
                    ₹ INR
                  </span>
                </div>
              </div>
              <Slider
                value={[minSalary]}
                onValueChange={(v: number[]) => setMinSalary(v[0])}
                min={0}
                max={100}
                step={5}
                className="w-full"
              />
              <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                <span>Any</span>
                <span>₹1,00,00,000+</span>
              </div>
            </div>
          </Row>

          {/* Industries */}
          <Row label="Industries" hint="Tap Add or press Enter / comma">
            <ChipInput
              value={targetIndustries}
              onChange={setTargetIndustries}
              placeholder="Add an industry"
              suggestions={INDUSTRY_SUGGESTIONS}
            />
          </Row>

          {/* Notice period */}
          <Row label="Notice period">
            <Input
              value={noticePeriod}
              onChange={(e) => setNoticePeriod(e.target.value)}
              placeholder="e.g. 60 days, Immediate"
              className="max-w-xs"
            />
          </Row>
        </div>

        <div className="flex justify-end mt-6">
          <Button onClick={handleSave} disabled={update.isPending} size="lg">
            <Save className="h-4 w-4 mr-1.5" />
            {update.isPending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </Card>

      {/* Gmail Connection Card */}
      <GmailConnectionCard clientId={client.id} />

      {/* Outreach Settings Card */}
      <Card className="p-6">
        <h3 className="font-display text-xl mb-4">Outreach settings</h3>
        <div className="divide-y divide-border">
          <Row label="WhatsApp">
            <Input
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="+91 98765 43210"
              className="max-w-sm"
            />
          </Row>
          <Row label="CSM notes">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Onboarding call insights, blockers, special preferences…"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </Row>
        </div>
        <div className="flex justify-end mt-4">
          <Button onClick={handleSave} disabled={update.isPending} variant="outline">
            <Save className="h-4 w-4 mr-1.5" />
            {update.isPending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </Card>

      {/* Premium tier settings — CSM/admin only, collapsed by default */}
      {isCsmOrAdmin ? (
        <Card className="p-0 overflow-hidden">
          <button
            onClick={() => setTierSectionOpen((v) => !v)}
            className="w-full flex items-center justify-between p-5 hover:bg-secondary/30 transition-colors text-left"
            type="button"
          >
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-amber-100 to-amber-200 dark:from-amber-900/30 dark:to-amber-800/30 flex items-center justify-center">
                <Crown className="h-4 w-4 text-amber-600" />
              </div>
              <div>
                <div className="text-sm font-medium">Premium tier settings</div>
                <div className="text-xs text-muted-foreground">
                  CSM-only · Current tier: <span className="font-medium">{tier === "premium" ? "Premium" : "Standard"}</span>
                </div>
              </div>
            </div>
            <ChevronRight
              className={cn(
                "h-4 w-4 text-muted-foreground transition-transform",
                tierSectionOpen ? "rotate-90" : ""
              )}
            />
          </button>

          {tierSectionOpen ? (
            <div className="px-5 pb-5 pt-1 border-t border-border">
              <div className="text-xs text-muted-foreground mb-4 mt-3">
                Premium tier unlocks VC portfolio targeting, 30-day strategic campaigns, multi-touch outreach cadences, and warm-intro mapping. Standard tier clients are unaffected.
              </div>
              <div className="grid grid-cols-2 gap-3 max-w-md">
                <button
                  type="button"
                  onClick={() => handleTierChange("standard")}
                  disabled={update.isPending}
                  className={cn(
                    "p-4 rounded-lg border-2 text-left transition-all",
                    tier === "standard"
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/40"
                  )}
                >
                  <div className="text-sm font-medium">Standard</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    Default workflow · 30-day sprint
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleTierChange("premium")}
                  disabled={update.isPending}
                  className={cn(
                    "p-4 rounded-lg border-2 text-left transition-all relative",
                    tier === "premium"
                      ? "border-amber-500 bg-amber-50/50 dark:bg-amber-950/20"
                      : "border-border hover:border-amber-500/40"
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                    <div className="text-sm font-medium">Premium</div>
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    Leadership tier · 30-LPA+
                  </div>
                </button>
              </div>
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col md:flex-row gap-2 md:gap-8 py-5">
      <div className="md:w-48 shrink-0">
        <div className="font-medium text-sm">{label}</div>
        {hint ? <div className="text-xs text-muted-foreground mt-0.5">{hint}</div> : null}
      </div>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}
