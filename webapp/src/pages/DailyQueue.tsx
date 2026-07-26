import { useState } from "react";
import { Link } from "react-router-dom";
import { useTodayQueue, useMarkSent, useUpdateOutreach, useDeleteOutreach } from "@/hooks/useOutreach";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Outreach } from "@/types";
import { Mail, Linkedin, MessageSquare, Send, CheckCircle2, Copy, Trash2, ExternalLink, Inbox } from "lucide-react";
import { toast } from "sonner";
import { useSendBatchStatus } from "@/hooks/useSendBatch";
import { SendAllDialog, SendBatchProgress } from "@/components/queue/SendAllQueued";

export default function DailyQueue() {
  const { data: queue, isPending } = useTodayQueue();
  const [editing, setEditing] = useState<Outreach | null>(null);
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [batchId, setBatchId] = useState<string | null>(null);

  const { data: batchStatus } = useSendBatchStatus(batchId);
  const batchRunning = batchStatus?.status === "running";

  const total = queue?.queued.length ?? 0;
  const emailQueuedCount = (queue?.queued ?? []).filter(
    (o) => o.channel === "email"
  ).length;
  const byClient: Record<string, { name: string; items: Outreach[] }> = {};
  (queue?.queued ?? []).forEach((o) => {
    const id = o.clientId;
    if (!byClient[id])
      byClient[id] = { name: o.client?.fullName ?? "-", items: [] };
    byClient[id].items.push(o);
  });

  return (
    <div>
      <PageHeader
        eyebrow="Daily queue"
        title="Today's outbox"
        subtitle="Every drafted outreach for your clients, organized for one-shot execution."
        actions={
          <Button
            size="lg"
            onClick={() => setSendDialogOpen(true)}
            disabled={emailQueuedCount === 0 || batchRunning}
          >
            <Send className="h-4 w-4 mr-2" />
            Send all queued
          </Button>
        }
      />

      <div className="px-6 lg:px-10 py-6 space-y-5">
        {batchId ? (
          <SendBatchProgress batchId={batchId} onDismiss={() => setBatchId(null)} />
        ) : null}

        <div className="grid grid-cols-3 gap-3">
          <Stat label="Queued" value={total} accent />
          <Stat label="Sent today" value={queue?.sentToday ?? 0} />
          <Stat label="Replied today" value={queue?.repliedToday ?? 0} />
        </div>

        {isPending ? null : total === 0 ? (
          <Card className="p-12 text-center">
            <Inbox className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <div className="font-display text-3xl mb-2">Inbox zero.</div>
            <p className="text-sm text-muted-foreground">
              Beautiful. Open a client and find new jobs to refill the queue.
            </p>
          </Card>
        ) : (
          Object.entries(byClient).map(([clientId, group]) => (
            <Card key={clientId} className="overflow-hidden">
              <div className="px-5 py-3 border-b border-border bg-secondary/30 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-full bg-primary/15 text-primary text-xs font-semibold flex items-center justify-center">
                    {group.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <Link
                      to={`/clients/${clientId}`}
                      className="text-sm font-medium hover:text-primary transition-colors"
                    >
                      {group.name}
                    </Link>
                    <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                      {group.items.length} pending
                    </div>
                  </div>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link to={`/clients/${clientId}?tab=outreach`}>
                    Open client
                    <ExternalLink className="h-3 w-3 ml-1.5" />
                  </Link>
                </Button>
              </div>
              <div className="divide-y divide-border">
                {group.items.map((o) => (
                  <QueueRow
                    key={o.id}
                    outreach={o}
                    onEdit={() => setEditing(o)}
                    sendDisabled={batchRunning}
                  />
                ))}
              </div>
            </Card>
          ))
        )}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          {editing ? <EditOutreach o={editing} onClose={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>

      <SendAllDialog
        open={sendDialogOpen}
        onOpenChange={setSendDialogOpen}
        emailQueuedCount={emailQueuedCount}
        onStarted={(id) => setBatchId(id)}
      />
    </div>
  );
}

function QueueRow({
  outreach,
  onEdit,
  sendDisabled,
}: {
  outreach: Outreach;
  onEdit: () => void;
  sendDisabled?: boolean;
}) {
  const markSent = useMarkSent();
  const del = useDeleteOutreach();

  const copyContent = () => {
    const content = outreach.subject
      ? `Subject: ${outreach.subject}\n\n${outreach.message}`
      : outreach.message;
    navigator.clipboard.writeText(content);
    toast.success("Copied - paste & send from " + outreach.channel.replace("_", " "));
  };

  return (
    <div className="px-5 py-3 flex items-start gap-3 hover:bg-secondary/20 transition-colors">
      <ChannelChip channel={outreach.channel} />
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <div className="text-sm font-medium truncate">
            {outreach.targetName}
            {outreach.targetTitle ? (
              <span className="text-muted-foreground font-normal"> · {outreach.targetTitle}</span>
            ) : null}
          </div>
          {outreach.followUpNumber > 0 ? (
            <Badge variant="outline" className="text-[10px] border-accent/40 bg-accent/10 text-foreground shrink-0">
              F/U #{outreach.followUpNumber}
            </Badge>
          ) : null}
        </div>
        <div className="text-xs text-muted-foreground">{outreach.targetCompany}</div>
        {outreach.subject ? (
          <div className="text-sm mt-1.5 truncate">{outreach.subject}</div>
        ) : null}
        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{outreach.message}</p>

        <div className="flex items-center gap-1 mt-2">
          <Button size="sm" variant="default" onClick={copyContent} className="h-7 text-xs">
            <Copy className="h-3 w-3 mr-1" />
            Copy
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => markSent.mutate(outreach.id)}
            disabled={sendDisabled}
            className="h-7 text-xs"
          >
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Mark sent
          </Button>
          <Button size="sm" variant="ghost" onClick={onEdit} className="h-7 text-xs">
            Edit
          </Button>
          {outreach.targetEmail ? (
            <a
              href={`mailto:${outreach.targetEmail}?subject=${encodeURIComponent(outreach.subject ?? "")}&body=${encodeURIComponent(outreach.message)}`}
              className="ml-auto text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
            >
              <Send className="h-3 w-3" />
              Open in mail
            </a>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 ml-auto text-muted-foreground hover:text-destructive"
            onClick={() => del.mutate(outreach.id)}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>
    </div>
  );
}

function EditOutreach({ o, onClose }: { o: Outreach; onClose: () => void }) {
  const [subject, setSubject] = useState(o.subject ?? "");
  const [message, setMessage] = useState(o.message);
  const update = useUpdateOutreach();

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-2xl">
          Edit · {o.channel.replace("_", " ")}
        </DialogTitle>
      </DialogHeader>
      {o.channel === "email" ? (
        <div className="space-y-1.5">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">
            Subject
          </label>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
      ) : null}
      <div className="space-y-1.5">
        <label className="text-xs uppercase tracking-wider text-muted-foreground">Message</label>
        <Textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={14}
          className="font-mono text-xs"
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={async () => {
            await update.mutateAsync({ id: o.id, subject, message });
            toast.success("Saved");
            onClose();
          }}
        >
          Save
        </Button>
      </div>
    </>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <Card className={`p-5 ${accent ? "border-primary/30 bg-primary/5" : ""}`}>
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
        {label}
      </div>
      <div className="font-display text-4xl">{value}</div>
    </Card>
  );
}

function ChannelChip({ channel }: { channel: string }) {
  const cls = "h-9 w-9 rounded-lg flex items-center justify-center shrink-0 border";
  if (channel === "email") {
    return (
      <div className={`${cls} bg-primary/15 border-primary/30 text-primary`}>
        <Mail className="h-4 w-4" />
      </div>
    );
  }
  if (channel.startsWith("linkedin")) {
    return (
      <div className={`${cls} bg-info/15 border-border text-foreground`}>
        <Linkedin className="h-4 w-4" />
      </div>
    );
  }
  return (
    <div className={`${cls} bg-secondary/40 border-border text-foreground`}>
      <MessageSquare className="h-4 w-4" />
    </div>
  );
}
