import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { WeeklyReport, SharedWeeklyReport } from "@/types";

export function useWeeklyReports(clientId?: string) {
  return useQuery({
    queryKey: ["weekly-reports", clientId],
    queryFn: () => api.get<WeeklyReport[]>(`/api/weekly-reports?clientId=${clientId}`),
    enabled: !!clientId,
  });
}

export function useGenerateWeeklyReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { clientId: string; weekStart?: string }) =>
      api.post<WeeklyReport>("/api/weekly-reports/generate", vars),
    onSuccess: (_d, vars) =>
      qc.invalidateQueries({ queryKey: ["weekly-reports", vars.clientId] }),
  });
}

interface GenerateAllResult {
  generated: number;
  skipped: number;
  total: number;
  errors: string[];
}

export function useGenerateAllWeeklyReports() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<GenerateAllResult>("/api/weekly-reports/generate-all"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["weekly-reports"] }),
  });
}

// Public, no-auth share fetch.
export function useSharedWeeklyReport(token?: string) {
  return useQuery({
    queryKey: ["shared-weekly-report", token],
    queryFn: () => api.get<SharedWeeklyReport>(`/api/public/weekly-report/${token}`),
    enabled: !!token,
  });
}
