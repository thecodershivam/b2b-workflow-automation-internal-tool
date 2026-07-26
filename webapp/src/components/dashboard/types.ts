export interface ActivityPoint {
  date: string;
  jobs: number;
  emails: number;
  replies: number;
}

export interface ActivityItem {
  id: string;
  type: "reply" | "opened" | "sent" | "job" | "kit" | "followup";
  text: string;
  time: string;
}

export interface FunnelRow {
  stage: string;
  count: number;
}

export type KpiTone = "blue" | "cyan" | "violet" | "emerald" | "amber" | "neutral";

export interface DonutStats {
  emailsSent: number;
  emailsOpened: number;
  replies: number;
  openRate: number;
  replyRate: number;
}
