import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface RawJob {
  jobTitle: string;
  company: string;
  location: string | null;
  jobUrl: string | null;
  jobDescription: string | null;
  salaryRange: string | null;
  postedAt: string | null;
  source: string;
  matchScore?: number;
  matchReason?: string | null;
}

export interface RawSearchResult {
  jobs: RawJob[];
  total: number;
  platforms: string[];
  platformCounts: Record<string, number>;
}

export interface StudioPrefill {
  keyword: string;
  location: string;
  workMode: string;
  minYears?: number;
  maxYears?: number;
  excludeCompanies: string[];
  targetRoles: string[];
  targetLocations: string[];
  skills: string[];
}

export function useRawJobSearch() {
  return useMutation({
    mutationFn: (input: {
      clientId: string;
      platforms: string[];
      keyword: string;
      location?: string;
      maxItems: number;
      exactPhrase?: boolean;
      minYears?: number;
      maxYears?: number;
      workMode?: string;
      excludeCompanies?: string[];
      excludeTitleKeywords?: string[];
      scoreResults?: boolean;
    }) => api.post<RawSearchResult>("/api/jobs/studio/search", input),
  });
}

export function useRawJobSave() {
  return useMutation({
    mutationFn: (input: {
      clientId: string;
      jobs: RawJob[];
      enrichDMs?: boolean;
    }) =>
      api.post<{ saved: number; skipped: number; total: number }>(
        "/api/jobs/studio/save",
        input,
      ),
  });
}

export function useStudioPrefill(clientId: string) {
  return useQuery({
    queryKey: ["studio-prefill", clientId],
    queryFn: () =>
      api.get<StudioPrefill>(`/api/jobs/studio/prefill?clientId=${clientId}`),
    enabled: !!clientId,
    staleTime: 5 * 60 * 1000,
  });
}
