import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Client } from "@/types";
import {
  User,
  Briefcase,
  FileText,
  Target,
  Calendar,
  Download,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Mail,
} from "lucide-react";

function parseList(val: string | null | undefined): string[] {
  if (!val) return [];
  try {
    return JSON.parse(val);
  } catch {
    return [];
  }
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function LabelValue({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="text-sm text-slate-900">{children || "-"}</div>
    </div>
  );
}

function SectionHeader({
  icon: Icon,
  title,
}: {
  icon: React.ElementType;
  title: string;
}) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <Icon className="h-4 w-4 text-slate-500" />
      <h3 className="font-display text-lg text-slate-900">{title}</h3>
    </div>
  );
}

function BadgeList({ items, emptyText }: { items: string[]; emptyText?: string }) {
  if (items.length === 0) {
    return <span className="text-sm text-slate-400">{emptyText || "-"}</span>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item, i) => (
        <Badge key={i} variant="secondary" className="text-xs">
          {item}
        </Badge>
      ))}
    </div>
  );
}

export function OnboardingPanel({ client }: { client: Client }) {
  const [showFullCvText, setShowFullCvText] = useState(false);

  const baseUrl = import.meta.env.VITE_BACKEND_URL || "";

  const targetRoles = parseList(client.targetRoles);
  const targetLocations = parseList(client.targetLocations);
  const targetIndustries = parseList(client.targetIndustries);
  const targetCompanies = parseList(client.targetCompanies);
  const blockedCompanies = parseList(client.blockedCompanies);
  const skills = parseList(client.skills);
  const employmentType = parseList(client.employmentType);

  const cvText = client.originalCvText ?? "";
  const hasCvFile = Boolean(client.originalCvUrl);
  const hasCvText = cvText.length > 0;
  const cvPreview = cvText.slice(0, 500);
  const cvIsTruncated = cvText.length > 500;

  return (
    <div className="space-y-6">
      {/* Personal Information */}
      <Card className="p-6">
        <SectionHeader icon={User} title="Personal Information" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
          <LabelValue label="Full Name">{client.fullName}</LabelValue>
          <LabelValue label="Email">
            {client.email ? (
              <a
                href={`mailto:${client.email}`}
                className="text-blue-600 hover:underline inline-flex items-center gap-1"
              >
                {client.email}
                <Mail className="h-3 w-3" />
              </a>
            ) : (
              "-"
            )}
          </LabelValue>
          <LabelValue label="Phone">{client.phone || "-"}</LabelValue>
          <LabelValue label="WhatsApp">{client.whatsapp || "-"}</LabelValue>
          <LabelValue label="Location">{client.location || "-"}</LabelValue>
          <LabelValue label="LinkedIn URL">
            {client.linkedinUrl ? (
              <a
                href={client.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline inline-flex items-center gap-1 break-all"
              >
                {client.linkedinUrl}
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            ) : (
              "-"
            )}
          </LabelValue>
        </div>
      </Card>

      {/* Career Details */}
      <Card className="p-6">
        <SectionHeader icon={Briefcase} title="Career Details" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
          <LabelValue label="Employment Status">
            {client.employmentStatus ? (
              <Badge
                variant="secondary"
                className={
                  client.employmentStatus === "employed"
                    ? "bg-green-100 text-green-800 hover:bg-green-100"
                    : "bg-amber-100 text-amber-800 hover:bg-amber-100"
                }
              >
                {client.employmentStatus === "employed" ? "Employed" : "Unemployed"}
              </Badge>
            ) : (
              "-"
            )}
          </LabelValue>
          <LabelValue label="Current/Last Role">
            {client.currentRole || "-"}
          </LabelValue>
          <LabelValue label="Current/Last Company">
            {client.currentCompany || "-"}
          </LabelValue>
          <LabelValue label="Years of Experience">
            {client.yearsExperience != null ? `${client.yearsExperience}` : "-"}
          </LabelValue>
          <LabelValue label="Current CTC">
            {client.currentCtc != null ? `${client.currentCtc} LPA` : "-"}
          </LabelValue>
        </div>
      </Card>

      {/* CV / Resume */}
      <Card className="p-6">
        <SectionHeader icon={FileText} title="CV / Resume" />
        {!hasCvFile && !hasCvText ? (
          <p className="text-sm text-slate-400">No CV uploaded</p>
        ) : (
          <div className="space-y-4">
            {hasCvFile ? (
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  asChild
                >
                  <a
                    href={`${baseUrl}/api/clients/${client.id}/cv/download`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Download className="h-4 w-4 mr-1.5" />
                    Download Original CV
                  </a>
                </Button>
              </div>
            ) : null}

            {hasCvText ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowFullCvText(!showFullCvText)}
                  className="text-sm text-blue-600 hover:text-blue-700 font-medium inline-flex items-center gap-1"
                >
                  View extracted text
                  {showFullCvText ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                {showFullCvText ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                      {cvIsTruncated && !showFullCvText ? cvPreview + "..." : cvText}
                    </pre>
                  </div>
                ) : (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                      {cvPreview}
                      {cvIsTruncated ? "..." : ""}
                    </pre>
                    {cvIsTruncated ? (
                      <button
                        type="button"
                        onClick={() => setShowFullCvText(true)}
                        className="text-xs text-blue-600 hover:text-blue-700 mt-2"
                      >
                        Show more
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}
      </Card>

      {/* Job Preferences */}
      <Card className="p-6">
        <SectionHeader icon={Target} title="Job Preferences" />
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-2 md:gap-8 py-3 border-b border-slate-100">
            <div className="md:w-44 shrink-0 text-sm text-slate-500">Target Roles</div>
            <div className="flex-1">
              <BadgeList items={targetRoles} emptyText="None specified" />
            </div>
          </div>
          <div className="flex flex-col md:flex-row gap-2 md:gap-8 py-3 border-b border-slate-100">
            <div className="md:w-44 shrink-0 text-sm text-slate-500">Preferred Locations</div>
            <div className="flex-1">
              <BadgeList items={targetLocations} emptyText="None specified" />
            </div>
          </div>
          <div className="flex flex-col md:flex-row gap-2 md:gap-8 py-3 border-b border-slate-100">
            <div className="md:w-44 shrink-0 text-sm text-slate-500">Target Industries</div>
            <div className="flex-1">
              <BadgeList items={targetIndustries} emptyText="None specified" />
            </div>
          </div>
          <div className="flex flex-col md:flex-row gap-2 md:gap-8 py-3 border-b border-slate-100">
            <div className="md:w-44 shrink-0 text-sm text-slate-500">Dream Companies</div>
            <div className="flex-1">
              <BadgeList items={targetCompanies} emptyText="None specified" />
            </div>
          </div>
          <div className="flex flex-col md:flex-row gap-2 md:gap-8 py-3 border-b border-slate-100">
            <div className="md:w-44 shrink-0 text-sm text-slate-500">Companies to Avoid</div>
            <div className="flex-1">
              <BadgeList items={blockedCompanies} emptyText="None specified" />
            </div>
          </div>
          <div className="flex flex-col md:flex-row gap-2 md:gap-8 py-3 border-b border-slate-100">
            <div className="md:w-44 shrink-0 text-sm text-slate-500">Skills</div>
            <div className="flex-1">
              <BadgeList items={skills} emptyText="None specified" />
            </div>
          </div>
          <div className="flex flex-col md:flex-row gap-2 md:gap-8 py-3 border-b border-slate-100">
            <div className="md:w-44 shrink-0 text-sm text-slate-500">Work Mode</div>
            <div className="flex-1">
              {client.workMode ? (
                <Badge variant="secondary" className="text-xs capitalize">
                  {client.workMode}
                </Badge>
              ) : (
                <span className="text-sm text-slate-400">-</span>
              )}
            </div>
          </div>
          <div className="flex flex-col md:flex-row gap-2 md:gap-8 py-3 border-b border-slate-100">
            <div className="md:w-44 shrink-0 text-sm text-slate-500">Employment Type</div>
            <div className="flex-1">
              <BadgeList items={employmentType} emptyText="-" />
            </div>
          </div>
          <div className="flex flex-col md:flex-row gap-2 md:gap-8 py-3 border-b border-slate-100">
            <div className="md:w-44 shrink-0 text-sm text-slate-500">Seniority Level</div>
            <div className="flex-1">
              {client.seniority ? (
                <Badge variant="secondary" className="text-xs capitalize">
                  {client.seniority}
                </Badge>
              ) : (
                <span className="text-sm text-slate-400">-</span>
              )}
            </div>
          </div>
          <div className="flex flex-col md:flex-row gap-2 md:gap-8 py-3 border-b border-slate-100">
            <div className="md:w-44 shrink-0 text-sm text-slate-500">Salary Range</div>
            <div className="flex-1 text-sm text-slate-900">
              {client.minSalaryLpa != null && client.maxSalaryLpa != null
                ? `${client.minSalaryLpa} - ${client.maxSalaryLpa} LPA`
                : client.minSalaryLpa != null
                  ? `${client.minSalaryLpa} LPA+`
                  : client.maxSalaryLpa != null
                    ? `Up to ${client.maxSalaryLpa} LPA`
                    : "-"}
            </div>
          </div>
          <div className="flex flex-col md:flex-row gap-2 md:gap-8 py-3">
            <div className="md:w-44 shrink-0 text-sm text-slate-500">Notice Period</div>
            <div className="flex-1 text-sm text-slate-900">
              {client.noticePeriod || "-"}
            </div>
          </div>
        </div>
      </Card>

      {/* Submission Info */}
      <Card className="p-6">
        <SectionHeader icon={Calendar} title="Submission Info" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
          <LabelValue label="Package Type">
            {client.packageType ? (
              <Badge variant="secondary" className="text-xs">
                {client.packageType}
              </Badge>
            ) : (
              "-"
            )}
          </LabelValue>
          <LabelValue label="Submitted on">
            {client.createdAt ? formatDate(client.createdAt) : "-"}
          </LabelValue>
        </div>
      </Card>
    </div>
  );
}
