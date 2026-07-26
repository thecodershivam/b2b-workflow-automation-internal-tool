import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { CvVariant, ParsedCv } from "@/types";

export function useUploadAndParseCv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, clientId }: { file: File; clientId?: string }) => {
      const formData = new FormData();
      formData.append("file", file);
      if (clientId) formData.append("clientId", clientId);

      const res = await api.raw("/api/cv/upload-and-parse", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.error?.message || "Upload failed");
      }

      const json = await res.json();
      return json.data as { text: string; parsed: ParsedCv };
    },
    onSuccess: (_d, vars) => {
      if (vars.clientId) {
        qc.invalidateQueries({ queryKey: ["client", vars.clientId] });
      }
    },
  });
}

export function useCvVariants(clientId?: string) {
  return useQuery({
    queryKey: ["cv-variants", clientId],
    queryFn: () => api.get<CvVariant[]>(`/api/cv?clientId=${clientId}`),
    enabled: !!clientId,
  });
}

export function useParseCv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ cvText, clientId }: { cvText: string; clientId?: string }) =>
      api.post<ParsedCv>("/api/cv/parse", { cvText, clientId }),
    onSuccess: (_d, vars) => {
      if (vars.clientId) {
        qc.invalidateQueries({ queryKey: ["client", vars.clientId] });
      }
    },
  });
}

export type CvVariantAngle = "leadership" | "ic_depth" | "generalist" | "target_role";

export function useGenerateCvVariant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ clientId, angle }: { clientId: string; angle: CvVariantAngle }) =>
      api.post<CvVariant>("/api/cv/generate", { clientId, angle }),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["cv-variants", vars.clientId] });
      qc.invalidateQueries({ queryKey: ["client-overview", vars.clientId] });
    },
  });
}

interface PreferenceSuggestions {
  targetRoles?: string[];
  targetIndustries?: string[];
  targetLocations?: string[];
  skills?: string[];
  seniority?: string;
  blockedCompanies?: string[];
  employmentType?: string[];
  workMode?: string;
}

export function useFillPreferencesFromCv() {
  return useMutation({
    mutationFn: (clientId: string) =>
      api.post<PreferenceSuggestions>("/api/cv/fill-preferences", { clientId }),
  });
}

export function useStructureCv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<CvVariant>(`/api/cv/${id}/structure`, {}),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["cv-variants", data.clientId] });
    },
  });
}

export function useDeleteCv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/cv/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cv-variants"] }),
  });
}
