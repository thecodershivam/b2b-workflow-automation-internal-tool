import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";

interface OnboardingData {
  fullName: string;
  email: string;
  phone?: string;
  whatsapp?: string;
  location?: string;
  linkedinUrl?: string;
  employmentStatus?: string;
  currentRole?: string;
  currentCompany?: string;
  yearsExperience?: number;
  currentCtc?: number;
  originalCvText?: string;
  originalCvFilename?: string;
  targetRoles?: string[];
  targetLocations?: string[];
  targetIndustries?: string[];
  targetCompanies?: string[];
  blockedCompanies?: string[];
  skills?: string[];
  workMode?: string;
  employmentType?: string[];
  seniority?: string;
  minSalaryLpa?: number;
  maxSalaryLpa?: number;
  noticePeriod?: string;
  packageType?: string;
}

interface OnboardingResult {
  publicSlug: string;
  clientId: string;
}

export type { OnboardingData };

export function useSubmitOnboarding() {
  return useMutation({
    mutationFn: (data: OnboardingData) =>
      api.post<OnboardingResult>("/api/public/onboard", data),
  });
}

export function useUploadOnboardingCv() {
  return useMutation({
    mutationFn: async (file: File) => {
      const baseUrl = import.meta.env.VITE_BACKEND_URL || "";
      const res = await fetch(`${baseUrl}/api/public/onboard/upload-cv`, {
        method: "POST",
        body: (() => {
          const fd = new FormData();
          fd.append("file", file);
          return fd;
        })(),
      });
      if (!res.ok) throw new Error("Failed to extract CV text");
      const json = await res.json();
      return json.data as { text: string; filename: string };
    },
  });
}

export interface ParsedCvResult {
  targetRoles?: string[];
  skills?: string[];
  seniority?: string;
  targetLocations?: string[];
  targetIndustries?: string[];
  currentRole?: string;
  currentCompany?: string;
  yearsExperience?: number;
  minSalaryLpa?: number;
  maxSalaryLpa?: number;
  workMode?: string;
  noticePeriod?: string;
  blockedCompanies?: string[];
}

export function useParseCv() {
  return useMutation({
    mutationFn: async (params: { cvText: string; currentCtc?: number }) => {
      console.log("[useParseCv] calling parse-cv, cvText length:", params.cvText?.length);
      const result = await api.post<ParsedCvResult>("/api/public/onboard/parse-cv", params);
      console.log("[useParseCv] parse-cv result:", JSON.stringify(result));
      return result;
    },
  });
}
