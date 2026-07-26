import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { JobMatch } from "@/types";

export interface ScanRun {
  id: string;
  clientId: string;
  platforms: string[];
  status: "running" | "done" | "failed";
  rawCount: number;
  savedCount: number;
  error?: string | null;
  startedAt: string;
  finishedAt?: string | null;
  jobs?: JobMatch[];
}

export interface ScanFilters {
  titles?: string[];
  titleAliases?: string[];
  matchMode?: "exact_smart" | "loose";
  locations?: string[];
  excludeTitleKeywords?: string[];
  excludeCompanies?: string[];
  minYears?: number | null;
  maxYears?: number | null;
  minSalaryLpa?: number | null;
  strictLocation?: boolean;
}

export function useStartScan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      clientId: string;
      platforms: string[];
      maxPerPlatform: number;
      postedWithinDays: number;
      filters?: ScanFilters;
    }) => api.post<{ runId: string; status: string }>("/api/jobs/scan", body),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["job-scans", vars.clientId] });
    },
  });
}

export function useScanRun(runId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["scan-run", runId],
    queryFn: () => api.get<ScanRun>(`/api/jobs/scan/${runId}`),
    enabled: !!runId && enabled,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "running" ? 3000 : false;
    },
  });
}

export function useScanHistory(clientId: string) {
  return useQuery({
    queryKey: ["job-scans", clientId],
    queryFn: () => api.get<ScanRun[]>(`/api/jobs/scans?clientId=${clientId}`),
    enabled: !!clientId,
  });
}
