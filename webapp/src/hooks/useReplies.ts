import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Outreach, ReplyCategory, ReplyScanStatus } from "@/types";

interface RepliesOpts {
  includeHandled?: boolean;
  category?: string;
}

export function useReplies(opts?: RepliesOpts) {
  return useQuery({
    queryKey: ["replies", opts],
    queryFn: () => {
      const params = new URLSearchParams();
      if (opts?.includeHandled) params.set("includeHandled", "true");
      if (opts?.category) params.set("category", opts.category);
      const qs = params.toString();
      return api.get<Outreach[]>(`/api/outreach/replies${qs ? `?${qs}` : ""}`);
    },
  });
}

export function useReplyCount() {
  return useQuery({
    queryKey: ["replies-count"],
    queryFn: async () => {
      const res = await api.get<{ count: number }>("/api/outreach/replies/count");
      return res.count;
    },
    refetchInterval: 30000,
  });
}

export function useScanReplies() {
  return useMutation({
    mutationFn: (body: { scope: "all" | "client"; clientId?: string }) =>
      api.post<{ scanId: string }>("/api/outreach/scan-replies", body),
  });
}

export function useReplyScanStatus(scanId: string | null) {
  return useQuery({
    queryKey: ["reply-scan-status", scanId],
    queryFn: () => api.get<ReplyScanStatus>(`/api/outreach/scan-replies/${scanId}`),
    enabled: !!scanId,
    refetchInterval: (query) => {
      const s = query.state.data?.status;
      return s === "done" || s === "failed" ? false : 1500;
    },
  });
}

export function useUpdateReply() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      replyCategory?: ReplyCategory;
      replyHandled?: boolean;
    }) => api.patch<Outreach>(`/api/outreach/${id}`, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["replies"] });
      queryClient.invalidateQueries({ queryKey: ["replies-count"] });
      queryClient.invalidateQueries({ queryKey: ["queue-today"] });
      queryClient.invalidateQueries({ queryKey: ["outreaches"] });
    },
  });
}
