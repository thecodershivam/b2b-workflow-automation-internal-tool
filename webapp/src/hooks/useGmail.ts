import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface ClientGmail {
  id: string;
  clientId: string;
  email: string;
  appPassword: string;
  label: string | null;
  isDefault: boolean;
  verifiedAt: string | null;
  createdAt: string;
}

export function useClientGmails(clientId?: string) {
  return useQuery({
    queryKey: ["gmails", clientId],
    queryFn: () => api.get<ClientGmail[]>(`/api/gmail?clientId=${clientId}`),
    enabled: !!clientId,
  });
}

export function useAddGmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { clientId: string; email: string; appPassword: string; label?: string }) =>
      api.post<ClientGmail>("/api/gmail", data),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["gmails", vars.clientId] });
    },
  });
}

export function useTestGmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.post<{ verified: boolean }>(`/api/gmail/${id}/test`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gmails"] });
    },
  });
}

export function useUpdateGmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; label?: string; isDefault?: boolean }) =>
      api.patch<ClientGmail>(`/api/gmail/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gmails"] });
    },
  });
}

export function useDeleteGmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/gmail/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gmails"] });
    },
  });
}

export function useSendOutreach() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (outreachId: string) =>
      api.post(`/api/outreach/${outreachId}/send`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["outreaches"] });
      qc.invalidateQueries({ queryKey: ["queue-today"] });
      qc.invalidateQueries({ queryKey: ["outreach-counts"] });
      qc.invalidateQueries({ queryKey: ["client-overview"] });
      qc.invalidateQueries({ queryKey: ["applied-jobs"] });
      qc.invalidateQueries({ queryKey: ["csv-jobs"] });
    },
  });
}
