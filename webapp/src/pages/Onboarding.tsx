import React, { useState, useCallback, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import type { OnboardingData } from "@/hooks/useOnboarding";
import { StepAboutYou } from "@/components/onboarding/StepAboutYou";
import { StepCareer } from "@/components/onboarding/StepCareer";
import { StepPreferences } from "@/components/onboarding/StepPreferences";
import { StepReview } from "@/components/onboarding/StepReview";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { label: "About you", shortLabel: "You" },
  { label: "Career", shortLabel: "Career" },
  { label: "Preferences", shortLabel: "Prefs" },
  { label: "Review", shortLabel: "Review" },
];

function StepTransition({ stepKey, children }: { stepKey: number; children: React.ReactNode }) {
  const [visible, setVisible] = useState(true);
  const prevKey = useRef(stepKey);

  useEffect(() => {
    if (stepKey !== prevKey.current) {
      setVisible(false);
      const timeout = setTimeout(() => {
        prevKey.current = stepKey;
        setVisible(true);
      }, 150);
      return () => clearTimeout(timeout);
    }
  }, [stepKey]);

  return (
    <div
      className={cn(
        "transition-all duration-200 ease-in-out",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
      )}
    >
      {children}
    </div>
  );
}

export function Onboarding() {
  const [searchParams] = useSearchParams();
  const packageType = searchParams.get("package") ?? undefined;

  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [aiFilledFields, setAiFilledFields] = useState<string[]>([]);
  const [aiParsing, setAiParsing] = useState(false);

  const handleAiFilled = useCallback((fields: string[]) => {
    setAiFilledFields((prev) => [...new Set([...prev, ...fields])]);
  }, []);

  const [data, setData] = useState<OnboardingData>({
    fullName: "",
    email: "",
    packageType,
    targetRoles: [],
    targetLocations: [],
    targetIndustries: [],
    targetCompanies: [],
    blockedCompanies: [],
    skills: [],
    employmentType: [],
  });

  const handleChange = useCallback((updates: Partial<OnboardingData>) => {
    setData((prev) => ({ ...prev, ...updates }));
    // Clear errors for updated fields
    const errorKeys = Object.keys(updates);
    if (errorKeys.length > 0) {
      setErrors((prev) => {
        const next = { ...prev };
        errorKeys.forEach((k) => delete next[k]);
        return next;
      });
    }
  }, []);

  const validateStep = (stepIndex: number): boolean => {
    const newErrors: Record<string, string> = {};
    if (stepIndex === 0) {
      if (!data.fullName.trim()) {
        newErrors.fullName = "Please enter your full name";
      }
      if (!data.email.trim()) {
        newErrors.email = "Please enter your email address";
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
        newErrors.email = "Please enter a valid email address";
      }
    }
    if (stepIndex === 2) {
      if (!data.targetRoles?.length) {
        newErrors.targetRoles = "Please add at least one target role";
      }
      if (!data.targetLocations?.length) {
        newErrors.targetLocations = "Please add at least one preferred location";
      }
      if (!data.workMode) {
        newErrors.workMode = "Please select a work mode";
      }
      if (!data.seniority) {
        newErrors.seniority = "Please select a seniority level";
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const goToStep = useCallback((target: number) => {
    setStep(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const next = () => {
    if (!validateStep(step)) return;
    goToStep(Math.min(step + 1, STEPS.length - 1));
  };

  const back = () => {
    goToStep(Math.max(step - 1, 0));
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      {/* Header / branding */}
      <header className="border-b border-slate-100 bg-white/80 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-2xl mx-auto px-4 md:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src="/logo.svg" alt="RecruitOps" className="h-8 w-8 rounded-lg" />
            <span className="font-display text-lg text-slate-900">RecruitOps</span>
          </div>
          {packageType ? (
            <span className="text-xs text-slate-400 bg-slate-50 border border-slate-100 rounded-full px-3 py-1">
              {packageType} package
            </span>
          ) : null}
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 md:px-6 py-8 md:py-12">
        {/* Progress bar */}
        <nav className="mb-8 md:mb-10">
          <div className="flex items-center justify-between">
            {STEPS.map((s, i) => (
              <div key={s.label} className="flex items-center flex-1 last:flex-none">
                <button
                  type="button"
                  onClick={() => {
                    // Allow going back but only forward if validated
                    if (i < step) {
                      goToStep(i);
                    } else if (i === step + 1 && validateStep(step)) {
                      goToStep(i);
                    }
                  }}
                  className={cn(
                    "flex items-center gap-2 group",
                    i <= step ? "cursor-pointer" : "cursor-default"
                  )}
                >
                  <div
                    className={cn(
                      "h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold transition-all duration-300 shrink-0",
                      i < step
                        ? "bg-blue-600 text-white shadow-sm"
                        : i === step
                          ? "bg-blue-600 text-white shadow-md ring-4 ring-blue-100"
                          : "bg-slate-100 text-slate-400 border border-slate-200"
                    )}
                  >
                    {i < step ? (
                      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                        <path
                          fillRule="evenodd"
                          d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                          clipRule="evenodd"
                        />
                      </svg>
                    ) : (
                      i + 1
                    )}
                  </div>
                  <span
                    className={cn(
                      "text-xs font-medium transition-colors hidden md:block",
                      i <= step ? "text-slate-800" : "text-slate-400"
                    )}
                  >
                    {s.label}
                  </span>
                  <span
                    className={cn(
                      "text-xs font-medium transition-colors block md:hidden",
                      i <= step ? "text-slate-800" : "text-slate-400"
                    )}
                  >
                    {s.shortLabel}
                  </span>
                </button>
                {i < STEPS.length - 1 ? (
                  <div className="flex-1 mx-2 md:mx-3">
                    <div className="h-0.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-blue-500 transition-all duration-500 ease-out rounded-full"
                        style={{ width: i < step ? "100%" : "0%" }}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </nav>

        {/* Step content card */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 md:p-8 min-h-[400px]">
          <StepTransition stepKey={step}>
            {step === 0 ? (
              <StepAboutYou data={data} onChange={handleChange} errors={errors} />
            ) : step === 1 ? (
              <StepCareer data={data} onChange={handleChange} onAiFilled={handleAiFilled} onAiParsingChange={setAiParsing} />
            ) : step === 2 ? (
              <StepPreferences data={data} onChange={handleChange} aiFilledFields={aiFilledFields} errors={errors} />
            ) : (
              <StepReview data={data} goToStep={goToStep} />
            )}
          </StepTransition>
        </div>

        {/* Navigation */}
        {step < STEPS.length - 1 ? (
          <div className="flex items-center justify-between mt-6">
            <Button
              type="button"
              variant="ghost"
              onClick={back}
              disabled={step === 0}
              className={cn(
                "min-h-[44px] text-slate-600 hover:text-slate-900 hover:bg-slate-100",
                step === 0 ? "invisible" : ""
              )}
            >
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Back
            </Button>
            <Button
              type="button"
              onClick={next}
              disabled={step === 1 && aiParsing}
              className={cn(
                "min-h-[44px] text-white shadow-sm px-6",
                step === 1 && aiParsing
                  ? "bg-slate-300 cursor-not-allowed"
                  : "bg-blue-600 hover:bg-blue-700"
              )}
            >
              {step === 1 && aiParsing ? "AI is analyzing your CV..." : step === STEPS.length - 2 ? "Review" : "Continue"}
              <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-start mt-6">
            <Button
              type="button"
              variant="ghost"
              onClick={back}
              className="min-h-[44px] text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Back
            </Button>
          </div>
        )}

        {/* Footer */}
        <footer className="text-center mt-12 pb-6">
          <p className="text-xs text-slate-400">
            Powered by RecruitOps. Your information is handled securely and never shared without consent.
          </p>
        </footer>
      </main>
    </div>
  );
}
