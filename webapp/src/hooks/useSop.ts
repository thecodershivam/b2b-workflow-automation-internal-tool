import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { SopItem, SopStatus, SopToday } from "@/types";

export function useSopToday(userId?: string) {
  return useQuery({
    queryKey: ["sop-today", userId ?? "me"],
    queryFn: () =>
      api.get<SopToday>(`/api/sop/today${userId ? `?userId=${userId}` : ""}`),
    refetchOnWindowFocus: true,
  });
}

export function useToggleSopCheck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { sopItemId: string; status: SopStatus }) =>
      api.put<{ ok: true }>("/api/sop/check", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sop-today"] }),
  });
}

export function useSopItems() {
  return useQuery({
    queryKey: ["sop-items"],
    queryFn: () => api.get<SopItem[]>("/api/sop/items"),
  });
}

function invalidateSop(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["sop-items"] });
  qc.invalidateQueries({ queryKey: ["sop-today"] });
}

export function useCreateSopItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { title: string; description?: string; order?: number }) =>
      api.post<SopItem>("/api/sop/items", data),
    onSuccess: () => invalidateSop(qc),
  });
}

export function useUpdateSopItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...data
    }: {
      id: string;
      title?: string;
      description?: string;
      order?: number;
      active?: boolean;
    }) => api.patch<SopItem>(`/api/sop/items/${id}`, data),
    onSuccess: () => invalidateSop(qc),
  });
}

export function useDeleteSopItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<{ ok: true }>(`/api/sop/items/${id}`),
    onSuccess: () => invalidateSop(qc),
  });
}
