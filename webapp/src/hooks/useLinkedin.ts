import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  LinkedinAudit,
  LinkedinReport,
  ScrapedLinkedinProfile,
  SharedLinkedinReport,
} from "@/types";

export function useLinkedinAudits(clientId?: string) {
  return useQuery({
    queryKey: ["linkedin-audits", clientId],
    queryFn: () => api.get<LinkedinAudit[]>(`/api/linkedin?clientId=${clientId}`),
    enabled: !!clientId,
  });
}

export interface ScrapeProfileInput {
  clientId: string;
  profileUrl: string;
}

export function useScrapeLinkedinProfile() {
  return useMutation({
    mutationFn: (data: ScrapeProfileInput) =>
      api.post<ScrapedLinkedinProfile>("/api/linkedin/scrape", data),
  });
}

export interface GenerateAuditInput {
  clientId: string;
  profileUrl: string;
  currentHeadline?: string;
  currentAbout?: string;
  useScrapedProfile?: boolean;
}

export function useGenerateLinkedinAudit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: GenerateAuditInput) => api.post<LinkedinAudit>("/api/linkedin/generate", data),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["linkedin-audits", vars.clientId] });
      qc.invalidateQueries({ queryKey: ["client-overview", vars.clientId] });
    },
  });
}

export function useLinkedinReports(auditId?: string) {
  return useQuery({
    queryKey: ["linkedin-reports", auditId],
    queryFn: () => api.get<LinkedinReport[]>(`/api/linkedin/${auditId}/reports`),
    enabled: !!auditId,
  });
}

export function usePublishLinkedinReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (auditId: string) =>
      api.post<LinkedinReport>(`/api/linkedin/${auditId}/publish`, {}),
    onSuccess: (_d, auditId) => {
      qc.invalidateQueries({ queryKey: ["linkedin-reports", auditId] });
      qc.invalidateQueries({ queryKey: ["linkedin-audits"] });
    },
  });
}

export function useSharedLinkedinReport(token?: string) {
  return useQuery({
    queryKey: ["shared-linkedin-report", token],
    queryFn: () => api.get<SharedLinkedinReport>(`/api/public/linkedin-report/${token}`),
    enabled: !!token,
  });
}

export function useDeleteLinkedinAudit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/linkedin/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["linkedin-audits"] }),
  });
}
