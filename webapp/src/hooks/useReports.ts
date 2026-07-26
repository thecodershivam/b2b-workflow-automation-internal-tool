import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { DailyReport } from "@/types";

export function useReports(clientId?: string) {
  return useQuery({
    queryKey: ["reports", clientId],
    queryFn: () => api.get<DailyReport[]>(`/api/reports?clientId=${clientId}`),
    enabled: !!clientId,
  });
}

export function useGenerateReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (clientId: string) => api.post<DailyReport>("/api/reports/generate", { clientId }),
    onSuccess: (_d, clientId) =>
      qc.invalidateQueries({ queryKey: ["reports", clientId] }),
  });
}

export interface CsmOverview {
  totalClients: number;
  sentLast7: number;
  repliesLast7: number;
  queuedNow: number;
  clients: { id: string; fullName: string; status: string; currentRole?: string | null; updatedAt: string }[];
}

export function useCsmOverview() {
  return useQuery({
    queryKey: ["csm-overview"],
    queryFn: () => api.get<CsmOverview>("/api/reports/csm/overview"),
  });
}
