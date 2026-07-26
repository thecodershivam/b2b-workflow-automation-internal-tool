import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Outreach } from "@/types";

export function useOutreaches(params?: {
  clientId?: string;
  status?: string;
  channel?: string;
  mine?: boolean;
}) {
  const qs = new URLSearchParams();
  if (params?.clientId) qs.set("clientId", params.clientId);
  if (params?.status) qs.set("status", params.status);
  if (params?.channel) qs.set("channel", params.channel);
  if (params?.mine) qs.set("mine", "true");

  return useQuery({
    queryKey: ["outreaches", params],
    queryFn: () => api.get<Outreach[]>(`/api/outreach${qs.size ? `?${qs}` : ""}`),
  });
}

export interface DailyQueue {
  queued: Outreach[];
  sentToday: number;
  repliedToday: number;
  scheduledToday: number;
}

export function useTodayQueue() {
  return useQuery({
    queryKey: ["queue-today"],
    queryFn: () => api.get<DailyQueue>("/api/outreach/queue/today"),
  });
}

export function useCreateOutreach() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<Outreach> & { attachmentData?: string }) => api.post<Outreach>("/api/outreach", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["outreaches"] });
      qc.invalidateQueries({ queryKey: ["queue-today"] });
      qc.invalidateQueries({ queryKey: ["outreach-counts"] });
      qc.invalidateQueries({ queryKey: ["csv-jobs"] });
    },
  });
}

export function useUpdateOutreach() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string } & Partial<Outreach> & { attachmentData?: string | null }) =>
      api.patch<Outreach>(`/api/outreach/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["outreaches"] });
      qc.invalidateQueries({ queryKey: ["queue-today"] });
      qc.invalidateQueries({ queryKey: ["client-overview"] });
      qc.invalidateQueries({ queryKey: ["outreach-counts"] });
      qc.invalidateQueries({ queryKey: ["applied-jobs"] });
      qc.invalidateQueries({ queryKey: ["csv-jobs"] });
    },
  });
}

export function useMarkSent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<Outreach>(`/api/outreach/${id}/mark-sent`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["outreaches"] });
      qc.invalidateQueries({ queryKey: ["queue-today"] });
      qc.invalidateQueries({ queryKey: ["client-overview"] });
      qc.invalidateQueries({ queryKey: ["outreach-counts"] });
      qc.invalidateQueries({ queryKey: ["applied-jobs"] });
      qc.invalidateQueries({ queryKey: ["csv-jobs"] });
    },
  });
}

export function useGenerateFollowUp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, followUpNumber }: { id: string; followUpNumber: number }) =>
      api.post<Outreach>(`/api/outreach/${id}/follow-up`, { followUpNumber }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["outreaches"] });
      qc.invalidateQueries({ queryKey: ["queue-today"] });
      qc.invalidateQueries({ queryKey: ["outreach-counts"] });
    },
  });
}

export function useDeleteOutreach() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/outreach/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["outreaches"] });
      qc.invalidateQueries({ queryKey: ["queue-today"] });
      qc.invalidateQueries({ queryKey: ["outreach-counts"] });
    },
  });
}

export function useProcessScheduled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ processed: number }>("/api/outreach/process-scheduled", {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["outreaches"] });
      qc.invalidateQueries({ queryKey: ["queue-today"] });
      qc.invalidateQueries({ queryKey: ["outreach-counts"] });
    },
  });
}

export interface FollowUpInfo {
  id: string;
  followUpNumber: number;
  status: string;
  scheduledFor?: string | null;
  sentAt?: string | null;
  subject?: string | null;
}

export function useFollowUps(outreachId?: string) {
  return useQuery({
    queryKey: ["follow-ups", outreachId],
    queryFn: () => api.get<FollowUpInfo[]>(`/api/outreach/${outreachId}/follow-ups`),
    enabled: !!outreachId,
  });
}

export interface OutreachAttachment {
  attachmentName: string | null;
  attachmentData: string | null;
}

export function useOutreachAttachment(id: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["outreach-attachment", id],
    queryFn: () => api.get<OutreachAttachment>(`/api/outreach/${id}/attachment`),
    enabled: !!id && enabled,
  });
}

export interface OutreachCounts {
  queued: number;
  scheduled: number;
  sent: number;
  replied: number;
  bounced: number;
  total: number;
}

export function useOutreachCounts(clientId: string) {
  return useQuery({
    queryKey: ["outreach-counts", clientId],
    queryFn: () => api.get<OutreachCounts>(`/api/outreach/counts?clientId=${clientId}`),
  });
}
