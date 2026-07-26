import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { OnboardingData } from "@/hooks/useOnboarding";
import { useSubmitOnboarding } from "@/hooks/useOnboarding";
import {
  User,
  Briefcase,
  Target,
  Pencil,
  Send,
  CheckCircle2,
  Loader2,
  AlertCircle,
  ExternalLink,
  Calendar,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

interface StepReviewProps {
  data: OnboardingData;
  goToStep: (step: number) => void;
}

const EXPERIENCE_MAP: Record<number, string> = {
  0: "Less than 1 year",
  1: "1-3 years",
  3: "3-5 years",
  5: "5-10 years",
  10: "10-15 years",
  15: "15+ years",
};

function ReviewSection({
  title,
  icon: Icon,
  stepIndex,
  goToStep,
  children,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  stepIndex: number;
  goToStep: (step: number) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-blue-600" />
          <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 text-xs text-blue-600 hover:text-blue-700 hover:bg-blue-50"
          onClick={() => goToStep(stepIndex)}
        >
          <Pencil className="h-3 w-3 mr-1" />
          Edit
        </Button>
      </div>
      <div className="px-4 py-3">{children}</div>
    </div>
  );
}

function FieldRow({ label, value }: { label: string; value?: string | number | null }) {
  if (!value && value !== 0) return null;
  return (
    <div className="flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-3 py-1.5">
      <span className="text-xs text-slate-400 sm:w-32 shrink-0">{label}</span>
      <span className="text-sm text-slate-800">{value}</span>
    </div>
  );
}

function TagList({ label, tags }: { label: string; tags?: string[] }) {
  if (!tags || tags.length === 0) return null;
  return (
    <div className="py-1.5">
      <span className="text-xs text-slate-400 block mb-1.5">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {tags.map((tag) => (
          <Badge key={tag} variant="secondary" className="text-xs bg-blue-50 text-blue-700 border border-blue-100">
            {tag}
          </Badge>
        ))}
      </div>
    </div>
  );
}

export function StepReview({ data, goToStep }: StepReviewProps) {
  const submitMutation = useSubmitOnboarding();
  const [slug, setSlug] = useState<string | null>(null);

  const handleSubmit = async () => {
    try {
      const result = await submitMutation.mutateAsync(data);
      setSlug(result.publicSlug);
    } catch {
      // Handled by mutation state
    }
  };

  // Success state
  if (slug) {
    return (
      <div className="text-center py-8">
        <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-5">
          <CheckCircle2 className="h-8 w-8 text-green-600" />
        </div>
        <h2 className="font-display text-3xl text-slate-900 mb-2">
          You're all set!
        </h2>
        <p className="text-slate-500 max-w-md mx-auto mb-6">
          Thank you, {data.fullName}. Your details have been submitted successfully.
          Book a kick-off call so we can hit the ground running.
        </p>

        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-5 max-w-md mx-auto mb-6">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Calendar className="h-5 w-5 text-blue-600" />
            <span className="font-semibold text-slate-900">Next step: Book your kick-off call</span>
          </div>
          <p className="text-sm text-slate-500 mb-4">
            A 30-minute call to discuss your goals, preferences, and game plan.
          </p>
          <a
            href={import.meta.env.VITE_KICKOFF_BOOKING_URL || "https://calendly.com/example/kick-off-call"}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors shadow-sm w-full justify-center min-h-[48px]"
          >
            <Calendar className="h-4 w-4" />
            Book your kick-off call
            <ExternalLink className="h-3.5 w-3.5 ml-1 opacity-70" />
          </a>
        </div>

        <Link
          to={`/share/${slug}`}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
        >
          View your live dashboard
          <ExternalLink className="h-4 w-4" />
        </Link>
        <p className="text-xs text-slate-400 mt-4">
          Bookmark your dashboard to track outreach, interviews, and progress.
        </p>
      </div>
    );
  }

  const hasPersonalInfo = data.fullName || data.email;
  const hasCareerInfo = data.currentRole || data.currentCompany || data.originalCvText;
  const hasPreferences =
    (data.targetRoles?.length ?? 0) > 0 ||
    (data.targetLocations?.length ?? 0) > 0 ||
    data.workMode ||
    data.seniority;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl md:text-3xl text-slate-900 mb-1">
          Review and submit
        </h2>
        <p className="text-sm text-slate-500">
          Double-check your details before we get started on your job hunt.
        </p>
      </div>

      <div className="space-y-4">
        {/* Personal Info */}
        {hasPersonalInfo ? (
          <ReviewSection title="Personal Info" icon={User} stepIndex={0} goToStep={goToStep}>
            <div className="divide-y divide-slate-50">
              <FieldRow label="Name" value={data.fullName} />
              <FieldRow label="Email" value={data.email} />
              <FieldRow label="Phone" value={data.phone} />
              <FieldRow label="WhatsApp" value={data.whatsapp} />
              <FieldRow label="Location" value={data.location} />
              <FieldRow label="LinkedIn" value={data.linkedinUrl} />
            </div>
          </ReviewSection>
        ) : null}

        {/* Career */}
        {hasCareerInfo ? (
          <ReviewSection title="Career" icon={Briefcase} stepIndex={1} goToStep={goToStep}>
            <div className="divide-y divide-slate-50">
              <FieldRow
                label="Status"
                value={data.employmentStatus === "unemployed" ? "Unemployed" : "Employed"}
              />
              <FieldRow
                label={data.employmentStatus === "unemployed" ? "Last role" : "Current role"}
                value={data.currentRole}
              />
              <FieldRow
                label={data.employmentStatus === "unemployed" ? "Last company" : "Company"}
                value={data.currentCompany}
              />
              <FieldRow
                label="Experience"
                value={
                  data.yearsExperience !== undefined
                    ? EXPERIENCE_MAP[data.yearsExperience] ?? `${data.yearsExperience} years`
                    : undefined
                }
              />
              <FieldRow
                label={data.employmentStatus === "unemployed" ? "Last CTC" : "Current CTC"}
                value={data.currentCtc ? `${data.currentCtc} LPA` : undefined}
              />
              {data.originalCvText ? (
                <div className="py-1.5">
                  <span className="text-xs text-slate-400 block mb-1">CV</span>
                  <span className="text-xs text-green-600 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" />
                    CV text provided ({data.originalCvText.length} characters)
                  </span>
                </div>
              ) : null}
            </div>
          </ReviewSection>
        ) : null}

        {/* Preferences */}
        {hasPreferences ? (
          <ReviewSection title="Job Preferences" icon={Target} stepIndex={2} goToStep={goToStep}>
            <div className="space-y-1">
              <TagList label="Target roles" tags={data.targetRoles} />
              <TagList label="Locations" tags={data.targetLocations} />
              <TagList label="Industries" tags={data.targetIndustries} />
              <TagList label="Dream companies" tags={data.targetCompanies} />
              <TagList label="Companies to avoid" tags={data.blockedCompanies} />
              <TagList label="Skills" tags={data.skills} />
              <FieldRow label="Work mode" value={data.workMode} />
              <TagList label="Employment type" tags={data.employmentType} />
              <FieldRow label="Seniority" value={data.seniority} />
              <FieldRow label="Min salary (LPA)" value={data.minSalaryLpa} />
              <FieldRow label="Max salary (LPA)" value={data.maxSalaryLpa} />
              <FieldRow label="Notice period" value={data.noticePeriod} />
            </div>
          </ReviewSection>
        ) : null}
      </div>

      {/* Submit area */}
      <div className="pt-2">
        {submitMutation.isError ? (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 mb-4">
            <AlertCircle className="h-4 w-4 text-red-500 shrink-0" />
            <p className="text-sm text-red-700">
              Something went wrong. Please try again or contact support.
            </p>
          </div>
        ) : null}

        <Button
          type="button"
          size="lg"
          className="w-full min-h-[48px] bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
          onClick={handleSubmit}
          disabled={submitMutation.isPending}
        >
          {submitMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              Submitting...
            </>
          ) : (
            <>
              <Send className="h-4 w-4 mr-2" />
              Submit and start my job hunt
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
