import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { DecisionMaker } from "@/types";

interface EnrichDmRequest {
  jobMatchId: string;
  dmIndex: number;
  linkedinUrl?: string;
  email?: string;
  mode?: "quick" | "deep";
}

export interface EnrichDmResult {
  dm: DecisionMaker;
  found: boolean;
  foundEmail: boolean;
  foundPhone: boolean;
  emailStatus?: string | null;
  domainTried?: string | null;
}

export function useEnrichDm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: EnrichDmRequest) =>
      api.post<EnrichDmResult>("/api/enrich/dm", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["jobs"] });
      qc.invalidateQueries({ queryKey: ["csv-jobs"] });
    },
  });
}
