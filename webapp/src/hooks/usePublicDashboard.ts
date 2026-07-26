import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface PublicDashboardJobMatch {
  id: string;
  jobTitle: string;
  company: string;
  location?: string | null;
  jobUrl?: string | null;
}

export interface PublicDashboardOutreach {
  id: string;
  channel: string;
  targetName: string;
  targetTitle?: string | null;
  targetCompany?: string | null;
  targetEmail?: string | null;
  subject?: string | null;
  status: string;
  sentAt?: string | null;
  repliedAt?: string | null;
  followUpNumber: number;
  createdAt: string;
  jobMatch?: PublicDashboardJobMatch | null;
}

export interface PublicDashboardCv {
  id: string;
  variantName: string;
  targetRole: string;
  atsScore?: number | null;
  highlights?: string | null;
}

export interface PublicDashboardLinkedin {
  id: string;
  overallScore?: number | null;
  newHeadline?: string | null;
  improvements?: string | null;
  createdAt: string;
}

export interface PublicCsvJob {
  id: string;
  jobTitle: string;
  company: string;
  companyLogo?: string | null;
  location?: string | null;
  jobUrl?: string | null;
  status: string;
  matchScore?: number | null;
  outreachSentCount?: number;
  createdAt: string;
}

export interface PublicDashboard {
  client: {
    id: string;
    fullName: string;
    currentRole?: string | null;
    currentCompany?: string | null;
    status: string;
    packageType?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    targetRoles?: string | null;
    assignedCsm?: { name: string; image?: string | null; email: string } | null;
  };
  stats: {
    totalSent: number;
    totalReplied: number;
    awaitingReply: number;
    replyRate: number;
    interviewsCount: number;
    cvVariantsCount: number;
    latestLinkedinScore: number | null;
  };
  outreaches: PublicDashboardOutreach[];
  cvVariants: PublicDashboardCv[];
  linkedinAudit: PublicDashboardLinkedin | null;
  csvJobs: PublicCsvJob[];
}

export function usePublicDashboard(slug: string | undefined) {
  return useQuery({
    queryKey: ["public-dashboard", slug],
    queryFn: () => api.get<PublicDashboard>(`/api/public/clients/${slug}`),
    enabled: !!slug,
  });
}
