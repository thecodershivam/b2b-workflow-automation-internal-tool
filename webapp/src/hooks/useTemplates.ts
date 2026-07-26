import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  DmCategory,
  EmailTemplate,
  EmailTemplateKind,
  JobMatch,
  Outreach,
  SeniorityBand,
} from "@/types";

export function useTemplates(params?: {
  kind?: EmailTemplateKind;
  clientId?: string;
  seniorityBand?: SeniorityBand;
  dmCategory?: DmCategory;
}) {
  const qs = new URLSearchParams();
  if (params?.kind) qs.set("kind", params.kind);
  if (params?.clientId) qs.set("clientId", params.clientId);
  if (params?.seniorityBand) qs.set("seniorityBand", params.seniorityBand);
  if (params?.dmCategory) qs.set("dmCategory", params.dmCategory);

  return useQuery({
    queryKey: ["templates", params],
    queryFn: () => api.get<EmailTemplate[]>(`/api/templates${qs.size ? `?${qs}` : ""}`),
    staleTime: 5 * 60 * 1000,
  });
}

// Apply a dm_variant template to a JobMatch's emailSubject/emailBody.
export function useApplyDmTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      jobId,
      dmIndex,
      templateId,
    }: {
      jobId: string;
      dmIndex: number;
      templateId?: string;
    }) =>
      api.post<JobMatch>(`/api/jobs/${jobId}/apply-dm-template`, {
        dmIndex,
        ...(templateId ? { templateId } : {}),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["jobs"] });
      qc.invalidateQueries({ queryKey: ["job"] });
    },
  });
}

// Apply a template (followup1/2 or dm_variant) to an existing outreach record.
export function useApplyOutreachTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      templateId,
      kind,
    }: {
      id: string;
      templateId?: string;
      kind?: EmailTemplateKind;
    }) =>
      api.post<Outreach>(`/api/outreach/${id}/apply-template`, {
        ...(templateId ? { templateId } : {}),
        ...(kind ? { kind } : {}),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["outreaches"] });
      qc.invalidateQueries({ queryKey: ["queue-today"] });
    },
  });
}

// ── Template library CRUD ──

export interface CreateTemplateInput {
  kind: EmailTemplateKind;
  dmCategory: DmCategory;
  seniorityBand: SeniorityBand;
  name: string;
  subjectTemplate: string;
  bodyTemplate: string;
  clientId?: string | null;
}

export function useCreateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTemplateInput) =>
      api.post<EmailTemplate>(`/api/templates`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["templates"] }),
  });
}

export interface UpdateTemplateInput {
  id: string;
  name?: string;
  subjectTemplate?: string;
  bodyTemplate?: string;
}

export function useUpdateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }: UpdateTemplateInput) =>
      api.patch<EmailTemplate>(`/api/templates/${id}`, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["templates"] }),
  });
}

export function useResetTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<EmailTemplate>(`/api/templates/${id}/reset`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["templates"] }),
  });
}

export function useDeleteTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<{ id: string }>(`/api/templates/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["templates"] }),
  });
}
