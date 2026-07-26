import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { ScheduledCampaign, CampaignPreview, CampaignStatus } from "@/types";

export interface CreateCampaignInput {
  name: string;
  scope: "all" | "client";
  clientId?: string;
  sendAt: string; // ISO string
  intervalSeconds: number;
  jitterSeconds: number;
}

// List of scheduled campaigns (newest first). Polls every 5s while any
// campaign is still pending or running, then stops once everything is terminal.
export function useCampaigns(status?: CampaignStatus) {
  return useQuery({
    queryKey: ["campaigns", status],
    queryFn: () =>
      api.get<ScheduledCampaign[]>(
        `/api/campaigns${status ? `?status=${status}` : ""}`
      ),
    refetchInterval: (query) => {
      const list = query.state.data;
      if (!list) return false;
      const active = list.some(
        (c) => c.status === "pending" || c.status === "running"
      );
      return active ? 5000 : false;
    },
  });
}

// Live count of queued emails currently in scope.
export function useCampaignPreview(scope: "all" | "client", clientId?: string) {
  const qs = new URLSearchParams({ scope });
  if (scope === "client" && clientId) qs.set("clientId", clientId);

  return useQuery({
    queryKey: ["campaign-preview", scope, clientId],
    queryFn: () => api.get<CampaignPreview>(`/api/campaigns/preview?${qs}`),
    // When scoped to a client, wait until a client is actually picked.
    enabled: scope === "all" || !!clientId,
  });
}

export function useCreateCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCampaignInput) =>
      api.post<ScheduledCampaign>("/api/campaigns", input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["campaigns"] }),
  });
}

export function useCancelCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.post<ScheduledCampaign>(`/api/campaigns/${id}/cancel`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["campaigns"] }),
  });
}

export function useDeleteCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<{ ok: true }>(`/api/campaigns/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["campaigns"] }),
  });
}
