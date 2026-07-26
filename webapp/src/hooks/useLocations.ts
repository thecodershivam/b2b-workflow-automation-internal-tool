import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface LocationResult {
  city: string;
  state: string;
  country: string;
  label: string;
}

export function useLocationSearch(query: string) {
  return useQuery({
    queryKey: ["locations", query],
    queryFn: () => api.get<LocationResult[]>(`/api/locations/search?q=${encodeURIComponent(query)}`),
    enabled: query.length >= 2,
    staleTime: 5 * 60 * 1000,
  });
}
