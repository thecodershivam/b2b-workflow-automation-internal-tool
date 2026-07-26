import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { SendBatchStatus } from "@/types";

export interface StartSendBatchInput {
  scope: "all" | "client";
  clientId?: string;
  intervalSeconds: number;
  jitterSeconds: number;
}

export interface StartSendBatchResult {
  batchId: string;
  total: number;
}

export function useStartSendBatch() {
  return useMutation({
    mutationFn: (input: StartSendBatchInput) =>
      api.post<StartSendBatchResult>("/api/outreach/send-batch", input),
  });
}

export function useSendBatchStatus(batchId: string | null) {
  return useQuery({
    queryKey: ["send-batch", batchId],
    queryFn: () => api.get<SendBatchStatus>(`/api/outreach/send-batch/${batchId}`),
    enabled: !!batchId,
    refetchInterval: (query) => {
      const s = query.state.data?.status;
      return s === "done" || s === "cancelled" || s === "failed" ? false : 1500;
    },
  });
}

export function useCancelSendBatch() {
  return useMutation({
    mutationFn: (batchId: string) =>
      api.post<SendBatchStatus>(`/api/outreach/send-batch/${batchId}/cancel`),
  });
}
