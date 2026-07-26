import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { DailyOpsClientStats, DailyOpsRun } from "@/types";

export function useDailyOpsToday() {
  return useQuery({
    queryKey: ["daily-ops-today"],
    queryFn: () => api.get<DailyOpsClientStats[]>("/api/daily-ops/today"),
    refetchInterval: 10000,
  });
}

export function useRunDailyOps() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (clientId: string) =>
      api.post<{ runId: string }>(`/api/daily-ops/run/${clientId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["daily-ops-today"] });
    },
  });
}

export function useRunAllDailyOps() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.post<{ runs: Array<{ clientId: string; runId: string }> }>(
        "/api/daily-ops/run-all"
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["daily-ops-today"] });
    },
  });
}

export function useDailyOpsStatus(runId: string | null) {
  return useQuery({
    queryKey: ["daily-ops-status", runId],
    queryFn: () => api.get<DailyOpsRun>(`/api/daily-ops/status/${runId}`),
    enabled: !!runId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === "done" || status === "failed") return false;
      return 2000;
    },
  });
}
