import { useMemo, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Mail, Linkedin, MessageSquare, CheckCircle2 } from "lucide-react";
import type { PublicDashboardOutreach } from "@/hooks/usePublicDashboard";

interface OutreachTableProps {
  outreaches: PublicDashboardOutreach[];
}

type Filter = "all" | "sent" | "replied" | "follow-up";

function fmtDate(d?: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function ChannelIcon({ channel }: { channel: string }) {
  if (channel === "email") {
    return (
      <div className="h-7 w-7 rounded-md bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
        <Mail className="h-3.5 w-3.5" />
      </div>
    );
  }
  if (channel.startsWith("linkedin")) {
    return (
      <div className="h-7 w-7 rounded-md bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
        <Linkedin className="h-3.5 w-3.5" />
      </div>
    );
  }
  return (
    <div className="h-7 w-7 rounded-md bg-muted text-muted-foreground flex items-center justify-center shrink-0">
      <MessageSquare className="h-3.5 w-3.5" />
    </div>
  );
}

function StatusPill({ o }: { o: PublicDashboardOutreach }) {
  if (o.repliedAt) {
    return (
      <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100 font-medium text-[10px] gap-1">
        <CheckCircle2 className="h-3 w-3" />
        Replied
      </Badge>
    );
  }
  if (o.followUpNumber > 0) {
    return (
      <Badge variant="outline" className="text-[10px] border-amber-200 bg-amber-50 text-amber-800">
        Follow-up #{o.followUpNumber}
      </Badge>
    );
  }
  if (o.sentAt) {
    return (
      <Badge variant="outline" className="text-[10px] border-blue-200 bg-blue-50 text-blue-700">
        Awaiting reply
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-[10px] text-muted-foreground">
      Drafted
    </Badge>
  );
}

export function OutreachTable({ outreaches }: OutreachTableProps) {
  const [filter, setFilter] = useState<Filter>("all");

  const counts = useMemo(() => {
    const all = outreaches.length;
    const sent = outreaches.filter((o) => o.sentAt && !o.repliedAt).length;
    const replied = outreaches.filter((o) => o.repliedAt).length;
    const followUp = outreaches.filter((o) => o.followUpNumber > 0).length;
    return { all, sent, replied, "follow-up": followUp };
  }, [outreaches]);

  const filtered = useMemo(() => {
    switch (filter) {
      case "sent":
        return outreaches.filter((o) => o.sentAt && !o.repliedAt);
      case "replied":
        return outreaches.filter((o) => o.repliedAt);
      case "follow-up":
        return outreaches.filter((o) => o.followUpNumber > 0);
      default:
        return outreaches;
    }
  }, [outreaches, filter]);

  return (
    <Card className="overflow-hidden">
      <div className="px-5 lg:px-6 py-4 lg:py-5 border-b border-border flex items-start justify-between gap-3 flex-wrap">
        <div>
          <div className="text-[10px] uppercase tracking-[0.18em] font-semibold text-muted-foreground">
            Outreach
          </div>
          <h2 className="font-display text-2xl lg:text-3xl mt-1">Where we've been reaching out</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Every email and message your team has sent on your behalf.
          </p>
        </div>
        <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
          <TabsList className="h-8">
            <TabsTrigger value="all" className="text-xs px-3">All ({counts.all})</TabsTrigger>
            <TabsTrigger value="sent" className="text-xs px-3">Sent ({counts.sent})</TabsTrigger>
            <TabsTrigger value="replied" className="text-xs px-3">Replied ({counts.replied})</TabsTrigger>
            <TabsTrigger value="follow-up" className="text-xs px-3">F/U ({counts["follow-up"]})</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {filtered.length === 0 ? (
        <div className="px-5 py-12 text-center text-sm text-muted-foreground">
          No outreach to show in this view.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[10px] uppercase tracking-wider font-semibold">Contact</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider font-semibold hidden md:table-cell">Company</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider font-semibold hidden lg:table-cell">Subject</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider font-semibold">Status</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider font-semibold text-right">Last activity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.slice(0, 50).map((o) => (
                <TableRow key={o.id} className="group">
                  <TableCell>
                    <div className="flex items-center gap-3 min-w-0">
                      <ChannelIcon channel={o.channel} />
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{o.targetName}</div>
                        {o.targetTitle ? (
                          <div className="text-xs text-muted-foreground truncate">{o.targetTitle}</div>
                        ) : null}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="text-sm">{o.targetCompany ?? "—"}</div>
                    {o.targetEmail ? (
                      <div className="text-xs text-muted-foreground truncate max-w-[180px]">
                        {o.targetEmail}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <div className="text-xs text-foreground truncate max-w-[260px]">
                      {o.subject ?? "—"}
                    </div>
                  </TableCell>
                  <TableCell>
                    <StatusPill o={o} />
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                    {fmtDate(o.repliedAt ?? o.sentAt ?? o.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Card>
  );
}
