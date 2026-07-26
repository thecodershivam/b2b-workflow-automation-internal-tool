import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { TeamMetrics, TeamMetricsRange } from "@/types";

export function useTeamMetrics(range: TeamMetricsRange) {
  return useQuery({
    queryKey: ["team-metrics", range],
    queryFn: () => api.get<TeamMetrics>(`/api/team/metrics?range=${range}`),
  });
}
