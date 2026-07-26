import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { ChipInput } from "@/components/ui/chip-input";
import type { OnboardingData } from "@/hooks/useOnboarding";
import { Target, MapPin, Factory, Building2, Ban, Wrench, Monitor, Briefcase, TrendingUp, IndianRupee, Clock, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { JOB_TITLES } from "@/data/job-titles";
import { SKILLS } from "@/data/skills";
import { INDUSTRIES } from "@/data/industries";
import { COMPANIES } from "@/data/companies";
import { LOCATIONS } from "@/data/locations";

interface StepPreferencesProps {
  data: OnboardingData;
  onChange: (updates: Partial<OnboardingData>) => void;
  aiFilledFields: string[];
  errors: Record<string, string>;
}

const WORK_MODES = [
  { value: "remote", label: "Remote", icon: Monitor },
  { value: "hybrid", label: "Hybrid", icon: Building2 },
  { value: "onsite", label: "Onsite", icon: MapPin },
  { value: "any", label: "Any", icon: Target },
];

const EMPLOYMENT_TYPES = [
  { value: "full-time", label: "Full-time" },
  { value: "part-time", label: "Part-time" },
  { value: "contract", label: "Contract" },
];

const SENIORITY_LEVELS = [
  { value: "entry", label: "Entry" },
  { value: "mid", label: "Mid" },
  { value: "senior", label: "Senior" },
  { value: "staff", label: "Staff" },
  { value: "principal", label: "Principal" },
];

function ToggleOption({
  active,
  onClick,
  children,
  className,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant={active ? "default" : "outline"}
      size="sm"
      onClick={onClick}
      className={cn(
        "min-h-[44px] transition-all",
        active
          ? "bg-blue-600 text-white hover:bg-blue-700 border-blue-600 shadow-sm"
          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900",
        className
      )}
    >
      {children}
    </Button>
  );
}

function AiBadge() {
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-600 bg-blue-50 border border-blue-100 rounded-full px-1.5 py-0.5 ml-1.5">
      <Sparkles className="h-2.5 w-2.5" />
      AI suggested
    </span>
  );
}

export function StepPreferences({ data, onChange, aiFilledFields, errors }: StepPreferencesProps) {
  const isAiFilled = (field: string) => aiFilledFields.includes(field);
  const toggleEmploymentType = (type: string) => {
    const current = data.employmentType ?? [];
    const updated = current.includes(type)
      ? current.filter((t) => t !== type)
      : [...current, type];
    onChange({ employmentType: updated });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl md:text-3xl text-slate-900 mb-1">
          Job preferences
        </h2>
        <p className="text-sm text-slate-500">
          Help us find the right roles for you. All fields are optional.
        </p>
      </div>

      {aiFilledFields.length > 0 ? (
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-blue-50 border border-blue-100">
          <Sparkles className="h-4 w-4 text-blue-500 mt-0.5 shrink-0" />
          <p className="text-xs text-blue-700">
            We've pre-filled some fields from your CV. Review and adjust anything that doesn't look right. You can add or remove items freely.
          </p>
        </div>
      ) : null}

      <div className="space-y-5">
        {/* Target Roles */}
        <div className="space-y-1.5">
          <Label className="text-slate-700 flex items-center gap-1.5">
            <Target className="h-3.5 w-3.5" />
            Target roles <span className="text-red-500">*</span>
            {isAiFilled("targetRoles") ? <AiBadge /> : null}
          </Label>
          <ChipInput
            value={data.targetRoles ?? []}
            onChange={(val) => onChange({ targetRoles: val })}
            placeholder="Start typing a role..."
            suggestions={JOB_TITLES}
          />
          {errors.targetRoles ? <p className="text-xs text-red-500">{errors.targetRoles}</p> : null}
        </div>

        {/* Target Locations */}
        <div className="space-y-1.5">
          <Label className="text-slate-700 flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" />
            Preferred locations <span className="text-red-500">*</span>
            {isAiFilled("targetLocations") ? <AiBadge /> : null}
          </Label>
          <ChipInput
            value={data.targetLocations ?? []}
            onChange={(val) => onChange({ targetLocations: val })}
            placeholder="Start typing a city or 'Remote'..."
            suggestions={LOCATIONS}
          />
          {errors.targetLocations ? <p className="text-xs text-red-500">{errors.targetLocations}</p> : null}
        </div>

        {/* Target Industries */}
        <div className="space-y-1.5">
          <Label className="text-slate-700 flex items-center gap-1.5">
            <Factory className="h-3.5 w-3.5" />
            Target industries
            {isAiFilled("targetIndustries") ? <AiBadge /> : null}
          </Label>
          <ChipInput
            value={data.targetIndustries ?? []}
            onChange={(val) => onChange({ targetIndustries: val })}
            placeholder="Start typing an industry..."
            suggestions={INDUSTRIES}
          />
        </div>

        {/* Target Companies + Blocked Companies */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-slate-700 flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5" />
              Dream companies
            </Label>
            <ChipInput
              value={data.targetCompanies ?? []}
              onChange={(val) => onChange({ targetCompanies: val })}
              placeholder="Start typing a company..."
              suggestions={COMPANIES}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-slate-700 flex items-center gap-1.5">
              <Ban className="h-3.5 w-3.5" />
              Companies to avoid
              {isAiFilled("blockedCompanies") ? <AiBadge /> : null}
            </Label>
            <ChipInput
              value={data.blockedCompanies ?? []}
              onChange={(val) => onChange({ blockedCompanies: val })}
              placeholder="Start typing a company..."
              suggestions={COMPANIES}
            />
          </div>
        </div>

        {/* Skills */}
        <div className="space-y-1.5">
          <Label className="text-slate-700 flex items-center gap-1.5">
            <Wrench className="h-3.5 w-3.5" />
            Key skills
            {isAiFilled("skills") ? <AiBadge /> : null}
          </Label>
          <ChipInput
            value={data.skills ?? []}
            onChange={(val) => onChange({ skills: val })}
            placeholder="Start typing a skill..."
            suggestions={SKILLS}
          />
        </div>

        {/* Work Mode */}
        <div className="space-y-2">
          <Label className="text-slate-700 flex items-center gap-1.5">
            <Monitor className="h-3.5 w-3.5" />
            Work mode <span className="text-red-500">*</span>
            {isAiFilled("workMode") ? <AiBadge /> : null}
          </Label>
          <div className="flex flex-wrap gap-2">
            {WORK_MODES.map((mode) => {
              const Icon = mode.icon;
              return (
                <ToggleOption
                  key={mode.value}
                  active={data.workMode === mode.value}
                  onClick={() => onChange({ workMode: data.workMode === mode.value ? undefined : mode.value })}
                >
                  <Icon className="h-3.5 w-3.5 mr-1.5" />
                  {mode.label}
                </ToggleOption>
              );
            })}
          </div>
          {errors.workMode ? <p className="text-xs text-red-500">{errors.workMode}</p> : null}
        </div>

        {/* Employment Type */}
        <div className="space-y-2">
          <Label className="text-slate-700 flex items-center gap-1.5">
            <Briefcase className="h-3.5 w-3.5" />
            Employment type
            <span className="text-xs text-slate-400 font-normal">(multi-select)</span>
          </Label>
          <div className="flex flex-wrap gap-2">
            {EMPLOYMENT_TYPES.map((type) => (
              <ToggleOption
                key={type.value}
                active={(data.employmentType ?? []).includes(type.value)}
                onClick={() => toggleEmploymentType(type.value)}
              >
                {type.label}
              </ToggleOption>
            ))}
          </div>
        </div>

        {/* Seniority */}
        <div className="space-y-2">
          <Label className="text-slate-700 flex items-center gap-1.5">
            <TrendingUp className="h-3.5 w-3.5" />
            Seniority level <span className="text-red-500">*</span>
            {isAiFilled("seniority") ? <AiBadge /> : null}
          </Label>
          <div className="flex flex-wrap gap-2">
            {SENIORITY_LEVELS.map((level) => (
              <ToggleOption
                key={level.value}
                active={data.seniority === level.value}
                onClick={() => onChange({ seniority: data.seniority === level.value ? undefined : level.value })}
              >
                {level.label}
              </ToggleOption>
            ))}
          </div>
          {errors.seniority ? <p className="text-xs text-red-500">{errors.seniority}</p> : null}
        </div>

        {/* Salary + Notice Period */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="minSalary" className="text-slate-700 flex items-center gap-1.5">
              <IndianRupee className="h-3.5 w-3.5" />
              Min salary (LPA)
            </Label>
            <Input
              id="minSalary"
              type="number"
              placeholder="e.g. 25"
              value={data.minSalaryLpa ?? ""}
              onChange={(e) =>
                onChange({
                  minSalaryLpa: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              className="min-h-[44px] bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="maxSalary" className="text-slate-700 flex items-center gap-1.5">
              <IndianRupee className="h-3.5 w-3.5" />
              Max salary (LPA)
            </Label>
            <Input
              id="maxSalary"
              type="number"
              placeholder="e.g. 50"
              value={data.maxSalaryLpa ?? ""}
              onChange={(e) =>
                onChange({
                  maxSalaryLpa: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              className="min-h-[44px] bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="noticePeriod" className="text-slate-700 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              Notice period
            </Label>
            <Input
              id="noticePeriod"
              placeholder="e.g. 30 days, Immediate"
              value={data.noticePeriod ?? ""}
              onChange={(e) => onChange({ noticePeriod: e.target.value })}
              className="min-h-[44px] bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
