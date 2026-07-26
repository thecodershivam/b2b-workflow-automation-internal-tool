import { useState, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { OnboardingData } from "@/hooks/useOnboarding";
import { useUploadOnboardingCv, useParseCv } from "@/hooks/useOnboarding";
import {
  Briefcase,
  Building2,
  Clock,
  FileText,
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  IndianRupee,
  Sparkles,
} from "lucide-react";

interface StepCareerProps {
  data: OnboardingData;
  onChange: (updates: Partial<OnboardingData>) => void;
  onAiFilled: (fields: string[]) => void;
  onAiParsingChange: (isParsing: boolean) => void;
}

const EXPERIENCE_OPTIONS = [
  { value: "0", label: "Less than 1 year" },
  { value: "1", label: "1-3 years" },
  { value: "3", label: "3-5 years" },
  { value: "5", label: "5-10 years" },
  { value: "10", label: "10-15 years" },
  { value: "15", label: "15+ years" },
];

export function StepCareer({ data, onChange, onAiFilled, onAiParsingChange }: StepCareerProps) {
  const [cvTab, setCvTab] = useState("upload");
  const [cvUploaded, setCvUploaded] = useState(false);
  const [aiStatus, setAiStatus] = useState<"idle" | "parsing" | "done" | "error">("idle");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadMutation = useUploadOnboardingCv();
  const parseCvMutation = useParseCv();

  const isUnemployed = data.employmentStatus === "unemployed";

  const handleCvParsed = async (cvText: string) => {
    console.log("[StepCareer] handleCvParsed called, text length:", cvText?.length);
    setAiStatus("parsing");
    onAiParsingChange(true);
    try {
      const parsed = await parseCvMutation.mutateAsync({ cvText, currentCtc: data.currentCtc });
      console.log("[StepCareer] parse-cv response:", JSON.stringify(parsed));
      const updates: Partial<OnboardingData> = {};
      const filled: string[] = [];

      if (parsed.currentRole && !data.currentRole) updates.currentRole = parsed.currentRole;
      if (parsed.currentCompany && !data.currentCompany) updates.currentCompany = parsed.currentCompany;
      if (parsed.yearsExperience !== undefined && data.yearsExperience === undefined) updates.yearsExperience = parsed.yearsExperience;
      if (parsed.targetRoles?.length) { updates.targetRoles = parsed.targetRoles; filled.push("targetRoles"); }
      if (parsed.skills?.length) { updates.skills = parsed.skills; filled.push("skills"); }
      if (parsed.seniority) { updates.seniority = parsed.seniority; filled.push("seniority"); }
      if (parsed.targetLocations?.length) { updates.targetLocations = parsed.targetLocations; filled.push("targetLocations"); }
      if (parsed.targetIndustries?.length) { updates.targetIndustries = parsed.targetIndustries; filled.push("targetIndustries"); }
      if (parsed.workMode && !data.workMode) { updates.workMode = parsed.workMode; filled.push("workMode"); }
      if (parsed.blockedCompanies?.length) { updates.blockedCompanies = parsed.blockedCompanies; filled.push("blockedCompanies"); }

      if (Object.keys(updates).length > 0) onChange(updates);
      if (filled.length > 0) onAiFilled(filled);
      setAiStatus(filled.length > 0 ? "done" : "error");
      onAiParsingChange(false);
    } catch (err) {
      console.error("[StepCareer] CV parsing failed:", err);
      setAiStatus("error");
      onAiParsingChange(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const result = await uploadMutation.mutateAsync(file);
      onChange({ originalCvText: result.text, originalCvFilename: result.filename });
      setCvUploaded(true);
      await handleCvParsed(result.text);
    } catch {
      // Error is handled by mutation state
    }
  };

  const handlePasteBlur = () => {
    if (data.originalCvText && data.originalCvText.trim().length >= 50 && aiStatus === "idle") {
      handleCvParsed(data.originalCvText);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl md:text-3xl text-slate-900 mb-1">
          Your career so far
        </h2>
        <p className="text-sm text-slate-500">
          Tell us about your position and share your CV.
        </p>
      </div>

      <div className="space-y-4">
        {/* Employment Status */}
        <div className="space-y-1.5">
          <Label className="text-slate-700 text-sm">Employment status</Label>
          <ToggleGroup
            type="single"
            value={data.employmentStatus || "employed"}
            onValueChange={(v) => {
              if (v) onChange({ employmentStatus: v });
            }}
            className="bg-slate-100 rounded-lg p-1 w-full"
          >
            <ToggleGroupItem
              value="employed"
              className="flex-1 text-sm h-10 rounded-md data-[state=on]:bg-white data-[state=on]:text-slate-900 data-[state=on]:shadow-sm"
            >
              Employed
            </ToggleGroupItem>
            <ToggleGroupItem
              value="unemployed"
              className="flex-1 text-sm h-10 rounded-md data-[state=on]:bg-white data-[state=on]:text-slate-900 data-[state=on]:shadow-sm"
            >
              Unemployed
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        {/* Current Role */}
        <div className="space-y-1.5">
          <Label htmlFor="currentRole" className="text-slate-700 flex items-center gap-1.5">
            <Briefcase className="h-3.5 w-3.5" />
            {isUnemployed ? "Last role" : "Current role"}
          </Label>
          <Input
            id="currentRole"
            placeholder="e.g. Senior Software Engineer"
            value={data.currentRole ?? ""}
            onChange={(e) => onChange({ currentRole: e.target.value })}
            className="min-h-[44px] bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500"
          />
        </div>

        {/* Company */}
        <div className="space-y-1.5">
          <Label htmlFor="currentCompany" className="text-slate-700 flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5" />
            {isUnemployed ? "Last company" : "Current company"}
          </Label>
          <Input
            id="currentCompany"
            placeholder={isUnemployed ? "e.g. Previous employer name" : "e.g. Infosys, TCS, or your startup name"}
            value={data.currentCompany ?? ""}
            onChange={(e) => onChange({ currentCompany: e.target.value })}
            className="min-h-[44px] bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500"
          />
        </div>

        {/* Years of Experience */}
        <div className="space-y-1.5">
          <Label className="text-slate-700 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            Years of experience
          </Label>
          <Select
            value={data.yearsExperience !== undefined ? String(data.yearsExperience) : ""}
            onValueChange={(val) => onChange({ yearsExperience: Number(val) })}
          >
            <SelectTrigger className="min-h-[44px] bg-white border-slate-200 text-slate-900 focus:ring-blue-500">
              <SelectValue placeholder="Select experience range" />
            </SelectTrigger>
            <SelectContent>
              {EXPERIENCE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* CTC */}
        <div className="space-y-1.5">
          <Label htmlFor="currentCtc" className="text-slate-700 flex items-center gap-1.5">
            <IndianRupee className="h-3.5 w-3.5" />
            {isUnemployed ? "Last CTC (LPA)" : "Current CTC (LPA)"}
          </Label>
          <Input
            id="currentCtc"
            type="number"
            placeholder="e.g. 12"
            value={data.currentCtc ?? ""}
            onChange={(e) => onChange({ currentCtc: e.target.value ? Number(e.target.value) : undefined })}
            className="min-h-[44px] bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500"
          />
          <p className="text-xs text-slate-400">Annual CTC in Lakhs Per Annum</p>
        </div>

        {/* CV Section */}
        <div className="space-y-1.5">
          <Label className="text-slate-700 flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5" />
            Your CV / Resume
          </Label>
          <Tabs value={cvTab} onValueChange={setCvTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2 bg-slate-100">
              <TabsTrigger value="upload" className="text-slate-600 data-[state=active]:text-slate-900 data-[state=active]:bg-white">
                Upload CV
              </TabsTrigger>
              <TabsTrigger value="paste" className="text-slate-600 data-[state=active]:text-slate-900 data-[state=active]:bg-white">
                Paste text
              </TabsTrigger>
            </TabsList>

            <TabsContent value="upload" className="mt-3">
              {cvUploaded ? (
                <div className="rounded-lg border border-green-200 bg-green-50 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span className="text-sm font-medium text-green-800">CV uploaded successfully</span>
                  </div>
                  {data.originalCvText ? (
                    <p className="text-xs text-green-700 line-clamp-3 mt-1">
                      {data.originalCvText.slice(0, 200)}...
                    </p>
                  ) : null}

                  {/* AI parsing status */}
                  {aiStatus === "parsing" ? (
                    <div className="flex items-center gap-2 mt-3 p-2 rounded-md bg-blue-50 border border-blue-100">
                      <Sparkles className="h-4 w-4 text-blue-500 animate-pulse" />
                      <span className="text-xs text-blue-700">Analyzing your CV with AI...</span>
                    </div>
                  ) : aiStatus === "done" ? (
                    <div className="flex items-center gap-2 mt-3 p-2 rounded-md bg-green-50 border border-green-100">
                      <Sparkles className="h-4 w-4 text-green-600" />
                      <span className="text-xs text-green-700">AI has pre-filled your preferences on the next step!</span>
                    </div>
                  ) : aiStatus === "error" ? (
                    <div className="flex items-center gap-2 mt-3 p-2 rounded-md bg-amber-50 border border-amber-100">
                      <AlertCircle className="h-4 w-4 text-amber-500" />
                      <span className="text-xs text-amber-700">AI analysis couldn't complete. You can fill preferences manually.</span>
                      <button
                        type="button"
                        className="text-xs text-blue-600 hover:text-blue-700 underline ml-auto"
                        onClick={() => {
                          if (data.originalCvText) handleCvParsed(data.originalCvText);
                        }}
                      >
                        Retry
                      </button>
                    </div>
                  ) : null}

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-2 text-green-700 hover:text-green-800 hover:bg-green-100 h-8"
                    onClick={() => {
                      setCvUploaded(false);
                      setAiStatus("idle");
                      onChange({ originalCvText: "" });
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                  >
                    Upload a different file
                  </Button>
                </div>
              ) : (
                <div
                  className="rounded-lg border-2 border-dashed border-slate-200 hover:border-blue-300 transition-colors p-8 text-center cursor-pointer"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadMutation.isPending ? (
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />
                      <p className="text-sm text-slate-600">Extracting text from your CV...</p>
                    </div>
                  ) : uploadMutation.isError ? (
                    <div className="flex flex-col items-center gap-2">
                      <AlertCircle className="h-8 w-8 text-red-400" />
                      <p className="text-sm text-red-600">Upload failed. Please try again.</p>
                      <p className="text-xs text-slate-400">Or paste your CV text in the other tab</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <Upload className="h-8 w-8 text-slate-400" />
                      <p className="text-sm text-slate-600">Click to upload your CV</p>
                      <p className="text-xs text-slate-400">PDF, DOCX, DOC, TXT (max 10 MB)</p>
                    </div>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.doc,.txt,.rtf"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </div>
              )}
            </TabsContent>

            <TabsContent value="paste" className="mt-3">
              <Textarea
                placeholder="Paste your CV / resume text here..."
                value={data.originalCvText ?? ""}
                onChange={(e) => onChange({ originalCvText: e.target.value })}
                onBlur={handlePasteBlur}
                className="min-h-[200px] bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500 resize-y"
              />
              <p className="text-xs text-slate-400 mt-1.5">
                Copy and paste the full text from your CV document.
              </p>
              {aiStatus === "parsing" ? (
                <div className="flex items-center gap-2 mt-2 p-2 rounded-md bg-blue-50 border border-blue-100">
                  <Sparkles className="h-4 w-4 text-blue-500 animate-pulse" />
                  <span className="text-xs text-blue-700">Analyzing your CV with AI...</span>
                </div>
              ) : aiStatus === "done" ? (
                <div className="flex items-center gap-2 mt-2 p-2 rounded-md bg-green-50 border border-green-100">
                  <Sparkles className="h-4 w-4 text-green-600" />
                  <span className="text-xs text-green-700">AI has pre-filled your preferences on the next step!</span>
                </div>
              ) : aiStatus === "error" ? (
                <div className="flex items-center gap-2 mt-2 p-2 rounded-md bg-amber-50 border border-amber-100">
                  <AlertCircle className="h-4 w-4 text-amber-500" />
                  <span className="text-xs text-amber-700">AI analysis couldn't complete. You can fill preferences manually.</span>
                  <button
                    type="button"
                    className="text-xs text-blue-600 hover:text-blue-700 underline ml-auto"
                    onClick={() => {
                      if (data.originalCvText) handleCvParsed(data.originalCvText);
                    }}
                  >
                    Retry
                  </button>
                </div>
              ) : null}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
