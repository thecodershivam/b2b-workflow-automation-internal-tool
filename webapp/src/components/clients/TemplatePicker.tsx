import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { useTemplates } from "@/hooks/useTemplates";
import type { EmailTemplate, EmailTemplateKind, DmCategory, SeniorityBand } from "@/types";
import { FileText, ChevronDown, Loader2, Sparkles } from "lucide-react";
import { useMemo } from "react";

// Frontend mirror of backend categorizeDM(). Kept in sync deliberately so the
// UI can pre-select the "auto-picked" template without a round-trip. If they
// drift, the user still gets the right template — the server re-classifies.
function categorizeDmTitle(title: string | null | undefined): DmCategory {
  if (!title) return "generic";
  const t = title.toLowerCase();
  if (
    /\b(recruit\w*|talent|sourc(er|ing)|\bta\b|\bhr\b|people\s+ops|head\s+of\s+people|hiring\s+partner|hr\s+business\s+partner|hrbp)\b/.test(
      t
    )
  ) {
    return "recruiter";
  }
  if (
    /\b(vp|svp|evp|chief|c[teofp]o|director|head\s+of|founder|managing\s+partner|general\s+partner)\b/.test(
      t
    )
  ) {
    return "director_plus";
  }
  if (/\b(manager|hiring\s+manager|engineering\s+lead|team\s+lead|tech\s+lead|group\s+lead)\b/.test(t)) {
    return "hiring_manager";
  }
  return "generic";
}

const DM_LABEL: Record<DmCategory, string> = {
  recruiter: "Recruiter",
  hiring_manager: "Hiring manager",
  director_plus: "Director+",
  generic: "Generic",
};

const SENIORITY_LABEL: Record<SeniorityBand, string> = {
  early: "Early career",
  mid: "Mid level",
  senior: "Senior",
  any: "Any",
};

// Map years of experience to a seniority band — mirrors backend
// seniorityFromYears() so the UI matches what the server will resolve.
function seniorityFromYears(years: number | null | undefined): SeniorityBand {
  if (years == null) return "mid";
  if (years <= 3) return "early";
  if (years <= 8) return "mid";
  return "senior";
}

interface TemplatePickerProps {
  kind: EmailTemplateKind;
  targetTitle?: string | null;
  candidateYears?: number | null;
  // Called when the user picks a template. Pass `null` for the auto-picked
  // option so callers can let the server decide.
  onPick: (template: EmailTemplate | null) => void | Promise<void>;
  isApplying?: boolean;
  buttonLabel?: string;
  size?: "sm" | "default";
  variant?: "default" | "outline" | "secondary" | "ghost";
  className?: string;
}

export function TemplatePicker({
  kind,
  targetTitle,
  candidateYears,
  onPick,
  isApplying = false,
  buttonLabel = "Apply template",
  size = "sm",
  variant = "outline",
  className,
}: TemplatePickerProps) {
  const { data: templates, isPending } = useTemplates({ kind });
  const autoCategory = useMemo(() => categorizeDmTitle(targetTitle), [targetTitle]);
  const autoSeniority = useMemo(() => seniorityFromYears(candidateYears), [candidateYears]);

  // Sort: matching (category + seniority) first, then matching category, then rest.
  const sorted = useMemo(() => {
    if (!templates) return [];
    return [...templates].sort((a, b) => {
      const aFullMatch =
        a.dmCategory === autoCategory &&
        (a.seniorityBand === autoSeniority || a.seniorityBand === "any");
      const bFullMatch =
        b.dmCategory === autoCategory &&
        (b.seniorityBand === autoSeniority || b.seniorityBand === "any");
      if (aFullMatch && !bFullMatch) return -1;
      if (bFullMatch && !aFullMatch) return 1;
      if (a.dmCategory === autoCategory && b.dmCategory !== autoCategory) return -1;
      if (b.dmCategory === autoCategory && a.dmCategory !== autoCategory) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [templates, autoCategory, autoSeniority]);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size={size} variant={variant} disabled={isApplying} className={className}>
          {isApplying ? (
            <Loader2 className="h-3 w-3 mr-1.5 animate-spin" />
          ) : (
            <FileText className="h-3 w-3 mr-1.5" />
          )}
          {buttonLabel}
          <ChevronDown className="h-3 w-3 ml-1 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel className="text-[11px] flex items-center justify-between">
          <span>Pick a template</span>
          <Badge variant="outline" className="text-[9px] font-normal">
            zero AI cost
          </Badge>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        <DropdownMenuItem
          onSelect={() => onPick(null)}
          className="cursor-pointer flex-col items-start gap-0.5"
        >
          <div className="flex items-center gap-1.5 w-full">
            <Sparkles className="h-3 w-3 text-primary" />
            <span className="font-medium text-sm">Auto-pick by recipient</span>
          </div>
          <span className="text-[10px] text-muted-foreground">
            Detected: {DM_LABEL[autoCategory]} · {SENIORITY_LABEL[autoSeniority]}
            {targetTitle ? ` · "${targetTitle}"` : ""}
          </span>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {isPending ? (
          <DropdownMenuItem disabled className="text-xs text-muted-foreground">
            Loading…
          </DropdownMenuItem>
        ) : sorted.length === 0 ? (
          <DropdownMenuItem disabled className="text-xs text-muted-foreground">
            No templates available
          </DropdownMenuItem>
        ) : (
          sorted.map((tpl) => (
            <DropdownMenuItem
              key={tpl.id}
              onSelect={() => onPick(tpl)}
              className="cursor-pointer flex-col items-start gap-0.5"
            >
              <div className="flex items-center gap-1.5 w-full">
                <span className="font-medium text-sm">{tpl.name}</span>
                {tpl.dmCategory === autoCategory &&
                (tpl.seniorityBand === autoSeniority || tpl.seniorityBand === "any") ? (
                  <Badge
                    variant="outline"
                    className="text-[9px] ml-auto border-primary/40 bg-primary/10 text-primary"
                  >
                    best match
                  </Badge>
                ) : tpl.dmCategory === autoCategory ? (
                  <Badge variant="outline" className="text-[9px] ml-auto">
                    role match
                  </Badge>
                ) : null}
              </div>
              <span className="text-[10px] text-muted-foreground line-clamp-1">
                {tpl.subjectTemplate}
              </span>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
