import { MessageCircle, Eye, Send, Briefcase, FileText, Bell, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActivityItem } from "./types";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  reply: MessageCircle, opened: Eye, sent: Send, job: Briefcase, kit: FileText, followup: Bell,
};

const TONES: Record<string, string> = {
  reply: "text-emerald-600 bg-emerald-50",
  opened: "text-blue-600 bg-blue-50",
  sent: "text-cyan-600 bg-cyan-50",
  job: "text-slate-700 bg-slate-100",
  kit: "text-blue-600 bg-blue-50",
  followup: "text-amber-600 bg-amber-50",
};

interface Props {
  items: ActivityItem[];
  title?: string;
  eyebrow?: string;
}

export function ActivityFeedCard({ items, title = "Activity feed", eyebrow = "Live" }: Props) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-1">{eyebrow}</div>
          <div className="text-lg sm:text-xl tracking-tight font-semibold text-slate-900">{title}</div>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 shrink-0">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Live
        </div>
      </div>

      {items.length ? (
        <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1 -mr-1">
          {items.map((it, i) => {
            const Icon = ICONS[it.type] ?? CheckCircle2;
            return (
              <div key={it.id} className="flex items-start gap-3 text-sm relative">
                {i < items.length - 1 ? <div className="absolute left-[13px] top-7 bottom-[-8px] w-px bg-slate-200" /> : null}
                <div className={cn("h-7 w-7 rounded-full flex items-center justify-center flex-shrink-0 relative z-10", TONES[it.type] ?? "bg-slate-100 text-slate-700")}>
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div className="flex-1 min-w-0 pb-1">
                  <div className="text-sm text-slate-900 leading-snug">{it.text}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{formatRelative(it.time)}</div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-sm text-slate-500 py-8 text-center">No activity yet.</div>
      )}
    </div>
  );
}

function formatRelative(iso: string) {
  const d = new Date(iso);
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
