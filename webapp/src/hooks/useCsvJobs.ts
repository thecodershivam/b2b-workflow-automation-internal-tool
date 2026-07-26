import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { JobMatch } from "@/types";

export function useCsvJobUpload() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ clientId, file }: { clientId: string; file: File }) => {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("clientId", clientId);
      const res = await api.raw("/api/csv-jobs/upload", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.error?.message || "Upload failed");
      }
      const json = await res.json();
      return json.data as { saved: number; skipped: number; skippedMissing: number; skippedDuplicate: number; total: number; detectedColumns: string[]; detectedPlatform: string };
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["csv-jobs", vars.clientId] });
      qc.invalidateQueries({ queryKey: ["jobs", { clientId: vars.clientId }] });
      qc.invalidateQueries({ queryKey: ["jobs"] });
    },
  });
}

export function useCsvJobs(clientId?: string, refetchInterval?: number | false, filters?: { date?: string; unscheduled?: boolean; addedToday?: boolean; addedThisWeek?: boolean; showAll?: boolean }) {
  const params = new URLSearchParams();
  if (clientId) params.set("clientId", clientId);
  if (filters?.date) params.set("date", filters.date);
  if (filters?.unscheduled) params.set("unscheduled", "true");
  if (filters?.addedToday) params.set("addedToday", "true");
  if (filters?.addedThisWeek) params.set("addedThisWeek", "true");
  if (filters?.showAll) params.set("showAll", "true");

  return useQuery({
    queryKey: ["csv-jobs", clientId, filters],
    queryFn: () => api.get<JobMatch[]>(`/api/csv-jobs?${params}`),
    enabled: !!clientId,
    refetchInterval: refetchInterval || false,
  });
}

export function useScheduleBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ jobIds, date }: { jobIds: string[]; date: string }) => {
      const res = await api.raw("/api/csv-jobs/schedule-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobIds, date }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.error?.message || "Schedule failed");
      }
      const json = await res.json();
      return json.data as { updated: number };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["csv-jobs"] });
    },
  });
}
