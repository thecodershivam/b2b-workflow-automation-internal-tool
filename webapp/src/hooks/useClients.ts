import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Client, User, Activity } from "@/types";

export type ClientListItem = Client & {
  outreachCount: number;
  jobsCount: number;
  cvVariantsCount: number;
  assignedCsm?: { id: string; name: string; email: string; image?: string | null } | null;
};

export interface CreateClientInput {
  fullName: string;
  email: string;
  phone?: string;
  whatsapp?: string;
  currentRole?: string;
  currentCompany?: string;
  yearsExperience?: number;
  location?: string;
  linkedinUrl?: string;
  gmailEmail?: string;
  packageType?: string;
  assignedCsmId?: string;
}

export interface UpdateClientInput extends Partial<CreateClientInput> {
  id: string;
  status?: string;
  tier?: "standard" | "premium";
  startDate?: string;
  endDate?: string;
  targetRoles?: string[];
  targetIndustries?: string[];
  targetLocations?: string[];
  targetCompanies?: string[];
  blockedCompanies?: string[];
  skills?: string[];
  employmentType?: string[];
  seniority?: string;
  minSalaryLpa?: number;
  maxSalaryLpa?: number;
  workMode?: string;
  noticePeriod?: string;
  notes?: string;
  originalCvText?: string;
}

export function useClients(params?: { csmId?: string; status?: string; search?: string }) {
  const qs = new URLSearchParams();
  if (params?.csmId) qs.set("csmId", params.csmId);
  if (params?.status) qs.set("status", params.status);
  if (params?.search) qs.set("search", params.search);

  return useQuery({
    queryKey: ["clients", params],
    queryFn: () => api.get<ClientListItem[]>(`/api/clients${qs.size ? `?${qs}` : ""}`),
  });
}

export function useClient(id?: string) {
  return useQuery({
    queryKey: ["client", id],
    queryFn: () => api.get<Client>(`/api/clients/${id}`),
    enabled: !!id,
  });
}

export interface ClientOverview {
  outreachByStatus: { status: string; count: number }[];
  jobsByStatus: { status: string; count: number }[];
  recentActivities: Activity[];
  totalOutreaches: number;
  totalJobs: number;
}

export function useClientOverview(id?: string) {
  return useQuery({
    queryKey: ["client-overview", id],
    queryFn: () => api.get<ClientOverview>(`/api/clients/${id}/overview`),
    enabled: !!id,
  });
}

export function useUsers() {
  return useQuery({
    queryKey: ["users"],
    queryFn: () => api.get<(User & { clientCount: number })[]>("/api/users"),
  });
}

export function useCreateClient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateClientInput) => api.post<Client>("/api/clients", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["clients"] }),
  });
}

export function useUpdateClient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: UpdateClientInput) =>
      api.patch<Client>(`/api/clients/${id}`, data),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["clients"] });
      qc.invalidateQueries({ queryKey: ["client", vars.id] });
    },
  });
}

export function useDeleteClient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/clients/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["clients"] }),
  });
}
