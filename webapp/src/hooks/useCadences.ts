import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  Cadence,
  CadenceEnrollmentDetail,
  CadenceEnrollmentSummary,
  CadenceTouch,
  CadenceTouchStatus,
  CadenceChannel,
} from "@/types";

export function useCadences(clientId?: string) {
  return useQuery({
    queryKey: ["cadences", clientId ?? "global"],
    queryFn: () => {
      const qs = clientId ? `?clientId=${clientId}` : "";
      return api.get<Cadence[]>(`/api/cadences${qs}`);
    },
    staleTime: 1000 * 60 * 10,
  });
}

export function useCadenceEnrollmentsByCampaign(campaignId?: string) {
  return useQuery({
    queryKey: ["cadence-enrollments", "campaign", campaignId],
    queryFn: () =>
      api.get<CadenceEnrollmentDetail[]>(
        `/api/cadences/enrollments/by-campaign/${campaignId}`,
      ),
    enabled: !!campaignId,
  });
}

export function useCadenceEnrollmentsByClient(clientId?: string) {
  return useQuery({
    queryKey: ["cadence-enrollments", "client", clientId],
    queryFn: () =>
      api.get<CadenceEnrollmentSummary[]>(
        `/api/cadences/enrollments/by-client/${clientId}`,
      ),
    enabled: !!clientId,
  });
}

export function useApplyCadence() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      cadenceId: string;
      campaignCompanyId: string;
      startDate?: string;
    }) =>
      api.post<CadenceEnrollmentDetail>("/api/cadences/enrollments", input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cadence-enrollments"] });
      qc.invalidateQueries({ queryKey: ["campaign"] });
    },
  });
}

export function useUpdateCadenceTouch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...input
    }: {
      id: string;
      status?: CadenceTouchStatus;
      notes?: string;
      scheduledFor?: string;
    }) => api.patch<CadenceTouch>(`/api/cadences/touches/${id}`, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cadence-enrollments"] });
      qc.invalidateQueries({ queryKey: ["campaign"] });
    },
  });
}

export function useDeleteCadenceEnrollment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/cadences/enrollments/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cadence-enrollments"] });
    },
  });
}

export const CHANNEL_LABEL: Record<CadenceChannel, string> = {
  email: "Email",
  linkedin_connect: "LinkedIn connect",
  linkedin_message: "LinkedIn DM",
};

export const CHANNEL_TONE: Record<CadenceChannel, string> = {
  email: "text-blue-600 dark:text-blue-300",
  linkedin_connect: "text-cyan-600 dark:text-cyan-300",
  linkedin_message: "text-cyan-700 dark:text-cyan-200",
};

export function enrollmentProgress(enrollment: CadenceEnrollmentDetail | CadenceEnrollmentSummary): {
  total: number;
  done: number;
  pending: number;
  pct: number;
  nextDue?: CadenceTouch;
  overdueCount: number;
} {
  const touches = enrollment.touches;
  const total =
    "cadence" in enrollment && "steps" in enrollment.cadence
      ? (enrollment as CadenceEnrollmentDetail).cadence.steps.length
      : touches.length;
  const done = touches.filter((t) => t.status !== "pending").length;
  const pending = touches.filter((t) => t.status === "pending").length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const nextDue = touches
    .filter((t) => t.status === "pending")
    .sort(
      (a, b) =>
        new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime(),
    )[0];
  const now = Date.now();
  const overdueCount = touches.filter(
    (t) => t.status === "pending" && new Date(t.scheduledFor).getTime() < now,
  ).length;
  return { total, done, pending, pct, nextDue, overdueCount };
}
