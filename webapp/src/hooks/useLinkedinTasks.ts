import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { LinkedinTask, LinkedinTasksToday, LinkedinTaskStatus } from "@/types";

export function useLinkedinTasksToday(csmId?: string) {
  const params = csmId ? `?csmId=${csmId}` : "";
  return useQuery({
    queryKey: ["linkedin-tasks-today", csmId ?? "all"],
    queryFn: () => api.get<LinkedinTasksToday[]>(`/api/linkedin-tasks/today${params}`),
    refetchOnWindowFocus: true,
  });
}

// Pending count across clients — drives the sidebar badge.
export function useLinkedinTaskCount() {
  return useQuery({
    queryKey: ["linkedin-tasks-count"],
    queryFn: async () => {
      const tasks = await api.get<LinkedinTask[]>("/api/linkedin-tasks?status=pending");
      return tasks.length;
    },
    refetchInterval: 60000,
  });
}

interface GenerateResult {
  created: LinkedinTask[];
  message?: string;
}

export function useGenerateLinkedinTasks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (clientId: string) =>
      api.post<GenerateResult>(`/api/linkedin-tasks/generate/${clientId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["linkedin-tasks-today"] });
      queryClient.invalidateQueries({ queryKey: ["linkedin-tasks-count"] });
    },
  });
}

export function useUpdateLinkedinTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      status?: LinkedinTaskStatus;
      connectionNote?: string | null;
      firstMessage?: string | null;
      notes?: string | null;
    }) => api.patch<LinkedinTask>(`/api/linkedin-tasks/${id}`, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["linkedin-tasks-today"] });
      queryClient.invalidateQueries({ queryKey: ["linkedin-tasks-count"] });
    },
  });
}
