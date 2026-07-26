import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { JobMatch, DecisionMaker } from "@/types";

export function useJobs(params?: { clientId?: string; status?: string }) {
  const qs = new URLSearchParams();
  if (params?.clientId) qs.set("clientId", params.clientId);
  if (params?.status) qs.set("status", params.status);

  return useQuery({
    queryKey: ["jobs", params],
    queryFn: () => api.get<JobMatch[]>(`/api/jobs${qs.size ? `?${qs}` : ""}`),
  });
}

export function useJob(id?: string) {
  return useQuery({
    queryKey: ["job", id],
    queryFn: () => api.get<JobMatch>(`/api/jobs/${id}`),
    enabled: !!id,
  });
}

export function useFindJobs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ clientId, count }: { clientId: string; count: number }) =>
      api.post<JobMatch[]>("/api/jobs/find", { clientId, count }),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["jobs", { clientId: vars.clientId }] });
      qc.invalidateQueries({ queryKey: ["jobs"] });
      qc.invalidateQueries({ queryKey: ["client-overview", vars.clientId] });
    },
  });
}

export interface UpdateJobInput {
  id: string;
  status?: string;
  matchScore?: number;
  matchReason?: string;
  decisionMakers?: DecisionMaker[];
  emailSubject?: string;
  emailBody?: string;
}

export function useUpdateJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: UpdateJobInput) =>
      api.patch<JobMatch>(`/api/jobs/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["jobs"] });
      qc.invalidateQueries({ queryKey: ["job"] });
      qc.invalidateQueries({ queryKey: ["csv-jobs"] });
    },
  });
}

export function useDeleteJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/jobs/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["jobs"] });
      qc.invalidateQueries({ queryKey: ["csv-jobs"] });
    },
  });
}

export function useRegenerateEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<JobMatch>(`/api/jobs/${id}/regenerate-email`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["jobs"] });
      qc.invalidateQueries({ queryKey: ["job"] });
    },
  });
}

export function useGenerateEmailForDm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ jobId, dmIndex }: { jobId: string; dmIndex: number }) =>
      api.post<JobMatch>(`/api/jobs/${jobId}/generate-email-for-dm`, { dmIndex }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["jobs"] });
      qc.invalidateQueries({ queryKey: ["job"] });
      qc.invalidateQueries({ queryKey: ["csv-jobs"] });
    },
  });
}

export function useAppliedJobs(clientId?: string) {
  return useQuery({
    queryKey: ["applied-jobs", clientId],
    queryFn: () => api.get<(JobMatch & { outreachCount: number; lastOutreachSentAt: string | null; lastOutreachTarget: string | null })[]>(`/api/jobs/applied?clientId=${clientId}`),
    enabled: !!clientId,
  });
}

export function useBackfillDms() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (clientId: string) =>
      api.post<{ enriched: number; total: number }>("/api/jobs/backfill-dms", { clientId }),
    onSuccess: (_d, clientId) => {
      qc.invalidateQueries({ queryKey: ["jobs", { clientId }] });
      qc.invalidateQueries({ queryKey: ["jobs"] });
      qc.invalidateQueries({ queryKey: ["job"] });
    },
  });
}
