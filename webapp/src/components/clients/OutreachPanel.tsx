import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group";
import {
  useOutreaches,
  useUpdateOutreach,
  useMarkSent,
  useGenerateFollowUp,
  useDeleteOutreach,
  useFollowUps,
  useOutreachAttachment,
  useOutreachCounts,
} from "@/hooks/useOutreach";
import { useSendOutreach } from "@/hooks/useGmail";
import { useApplyOutreachTemplate } from "@/hooks/useTemplates";
import { ComposeEmailDialog } from "./ComposeEmailDialog";
import { CvAttachmentPicker } from "./CvAttachmentPicker";
import { TemplatePicker } from "./TemplatePicker";
import type { Client, Outreach, EmailTemplateKind } from "@/types";
import type { FollowUpInfo } from "@/hooks/useOutreach";
import { toast } from "sonner";
import {
  Send,
  CheckCircle2,
  MessageSquare,
  Trash2,
  Linkedin,
  Mail,
  ExternalLink,
  Loader2,
  Paperclip,
  Clock,
  CalendarClock,
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";

export function OutreachPanel({ client }: { client: Client }) {
  const [filter, setFilter] = useState<string>("queued");
  const { data: outreaches, isPending } = useOutreaches({
    clientId: client.id,
    status: filter === "all" ? undefined : filter,
  });
  const { data: counts } = useOutreachCounts(client.id);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = outreaches?.find((o) => o.id === editingId);

  const countLabel = (key: string) => {
    if (!counts) return "";
    const n = counts[key as keyof typeof counts] as number;
    return n > 0 ? ` (${n})` : "";
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h3 className="font-display text-2xl">Outreach pipeline</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Drafts queued by AI · CSM reviews, edits, sends from {client.gmailEmail ?? "client's Gmail"}.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <ComposeEmailDialog client={client} />
          <ToggleGroup
            type="single"
            value={filter}
            onValueChange={(v) => v && setFilter(v)}
            className="bg-secondary/40 p-1 rounded-lg"
          >
            <ToggleGroupItem value="queued" className="text-xs h-8 px-3 rounded-md">
              Queued{countLabel("queued")}
            </ToggleGroupItem>
            <ToggleGroupItem value="scheduled" className="text-xs h-8 px-3 rounded-md">
              Scheduled{countLabel("scheduled")}
            </ToggleGroupItem>
            <ToggleGroupItem value="sent" className="text-xs h-8 px-3 rounded-md">
              Sent{countLabel("sent")}
            </ToggleGroupItem>
            <ToggleGroupItem value="replied" className="text-xs h-8 px-3 rounded-md">
              Replied{countLabel("replied")}
            </ToggleGroupItem>
            <ToggleGroupItem value="all" className="text-xs h-8 px-3 rounded-md">
              All{countLabel("total")}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </Card>

      {counts && counts.total > 0 ? (
        <div className="flex items-center gap-3 text-xs text-muted-foreground px-1">
          {counts.queued > 0 ? <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-400" />{counts.queued} queued</span> : null}
          {counts.scheduled > 0 ? <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" />{counts.scheduled} scheduled</span> : null}
          {counts.sent > 0 ? <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-primary" />{counts.sent} sent</span> : null}
          {counts.replied > 0 ? <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" />{counts.replied} replied</span> : null}
          <span className="text-muted-foreground/60">·</span>
          <span>{counts.total} total</span>
        </div>
      ) : null}

      {isPending ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (outreaches?.length ?? 0) === 0 ? (
        <Card className="p-10 text-center">
          <MessageSquare className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
          <div className="font-display text-2xl mb-1">Nothing here</div>
          <p className="text-sm text-muted-foreground mb-4">
            Use "Compose email" above or open the Jobs tab to queue outreach.
          </p>
          <ComposeEmailDialog client={client} />
        </Card>
      ) : (
        <div className="space-y-2">
          {outreaches!.map((o, idx) => (
            <OutreachRow key={o.id} outreach={o} rowNumber={idx + 1} onEdit={() => setEditingId(o.id)} />
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditingId(null)}>
        <DialogContent className="max-w-2xl">
          {editing ? <OutreachEditor outreach={editing} client={client} onClose={() => setEditingId(null)} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function OutreachRow({ outreach, rowNumber, onEdit }: { outreach: Outreach; rowNumber: number; onEdit: () => void }) {
  const markSent = useMarkSent();
  const sendOutreach = useSendOutreach();
  const update = useUpdateOutreach();
  const followUp = useGenerateFollowUp();
  const del = useDeleteOutreach();
  const showTimeline = outreach.status === "sent" && outreach.followUpNumber === 0;

  return (
    <Card className="p-4 hover:border-primary/30 transition-colors">
      <div className="flex items-start gap-3">
        <div className="flex flex-col items-center gap-1 shrink-0">
          <span className="text-[10px] font-medium text-muted-foreground/60 tabular-nums">#{rowNumber}</span>
          <ChannelIcon channel={outreach.channel} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-medium text-sm">
                {outreach.targetName}
                {outreach.targetTitle ? (
                  <span className="text-muted-foreground"> · {outreach.targetTitle}</span>
                ) : null}
              </div>
              <div className="text-xs text-muted-foreground">
                {outreach.targetCompany}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {outreach.attachmentName ? (
                <Badge variant="outline" className="text-[10px] border-border gap-1">
                  <Paperclip className="h-2.5 w-2.5" />
                  CV
                </Badge>
              ) : null}
              <StatusBadge status={outreach.status} />
              {outreach.followUpNumber > 0 ? (
                <Badge variant="outline" className="text-[10px] border-accent/40 bg-accent/10 text-foreground">
                  F/U #{outreach.followUpNumber}
                </Badge>
              ) : null}
            </div>
          </div>

          {outreach.subject ? (
            <div className="mt-2 text-sm font-medium truncate">{outreach.subject}</div>
          ) : null}
          <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{outreach.message}</p>

          <div className="flex items-center gap-2 mt-3 flex-wrap">
            {outreach.status === "queued" ? (
              <>
                {outreach.channel === "email" && outreach.targetEmail ? (
                  <Button
                    size="sm"
                    variant="default"
                    onClick={() => {
                      sendOutreach.mutate(outreach.id, {
                        onSuccess: () => toast.success("Email sent! Follow-ups auto-scheduled."),
                        onError: (err) => toast.error((err as Error).message ?? "Failed to send email"),
                      });
                    }}
                    disabled={sendOutreach.isPending}
                  >
                    {sendOutreach.isPending ? (
                      <Loader2 className="h-3 w-3 mr-1.5 animate-spin" />
                    ) : (
                      <Mail className="h-3 w-3 mr-1.5" />
                    )}
                    {sendOutreach.isPending ? "Sending…" : "Send email"}
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant={outreach.channel === "email" && outreach.targetEmail ? "outline" : "default"}
                  onClick={() => markSent.mutate(outreach.id)}
                >
                  <Send className="h-3 w-3 mr-1.5" />
                  Mark sent
                </Button>
              </>
            ) : null}
            {outreach.status === "scheduled" ? (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarClock className="h-3 w-3" />
                {outreach.scheduledFor
                  ? `Scheduled for ${format(new Date(outreach.scheduledFor), "MMM d, yyyy")}`
                  : "Scheduled"}
              </div>
            ) : null}
            {outreach.status === "sent" ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    update.mutate({
                      id: outreach.id,
                      status: "replied",
                      repliedAt: new Date().toISOString(),
                    })
                  }
                >
                  <CheckCircle2 className="h-3 w-3 mr-1.5" />
                  Got reply
                </Button>
                {outreach.followUpNumber < 2 ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      followUp.mutate({
                        id: outreach.id,
                        followUpNumber: outreach.followUpNumber + 1,
                      })
                    }
                    disabled={followUp.isPending}
                  >
                    Draft follow-up
                  </Button>
                ) : null}
              </>
            ) : null}
            <Button size="sm" variant="ghost" onClick={onEdit}>
              Edit / view
            </Button>
            {outreach.targetEmail ? (
              <a
                className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                href={`mailto:${outreach.targetEmail}`}
              >
                <Mail className="h-3 w-3" />
                {outreach.targetEmail}
              </a>
            ) : null}
            {outreach.targetLinkedin ? (
              <a
                className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                href={outreach.targetLinkedin.startsWith("http") ? outreach.targetLinkedin : `https://${outreach.targetLinkedin}`}
                target="_blank"
                rel="noreferrer"
              >
                <Linkedin className="h-3 w-3" />
                LinkedIn
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              className="text-muted-foreground hover:text-destructive ml-auto"
              onClick={() => del.mutate(outreach.id)}
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>

          {outreach.sentAt ? (
            <div className="text-[10px] text-muted-foreground mt-2 uppercase tracking-wider">
              Sent {formatDistanceToNow(new Date(outreach.sentAt), { addSuffix: true })}
            </div>
          ) : null}

          {showTimeline ? <FollowUpTimeline outreachId={outreach.id} /> : null}
        </div>
      </div>
    </Card>
  );
}

function FollowUpTimeline({ outreachId }: { outreachId: string }) {
  const { data: followUps } = useFollowUps(outreachId);

  if (!followUps || followUps.length === 0) return null;

  return (
    <div className="mt-3 pt-3 border-t border-border/50">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1">
        <Clock className="h-3 w-3" />
        Follow-up schedule
      </div>
      <div className="space-y-1.5">
        {followUps.map((fu) => (
          <FollowUpRow key={fu.id} followUp={fu} />
        ))}
      </div>
    </div>
  );
}

function FollowUpRow({ followUp }: { followUp: FollowUpInfo }) {
  const isSent = followUp.status === "sent";
  const isScheduled = followUp.status === "scheduled";
  const isQueued = followUp.status === "queued";

  return (
    <div className="flex items-center gap-2">
      <div className={`h-4 w-4 rounded-full flex items-center justify-center shrink-0 ${
        isSent ? "bg-primary/15 text-primary" : isQueued ? "bg-warning/15 text-warning-foreground" : "bg-secondary text-muted-foreground"
      }`}>
        {isSent ? (
          <CheckCircle2 className="h-3 w-3" />
        ) : (
          <Clock className="h-2.5 w-2.5" />
        )}
      </div>
      <span className="text-xs">
        {followUp.followUpNumber === 1 ? "3-day follow-up" : "7-day follow-up"}
      </span>
      <span className="text-[10px] text-muted-foreground">
        {isSent && followUp.sentAt
          ? `Sent ${format(new Date(followUp.sentAt), "MMM d")}`
          : isQueued
            ? "Ready to send"
            : isScheduled && followUp.scheduledFor
              ? `Scheduled ${format(new Date(followUp.scheduledFor), "MMM d")}`
              : followUp.status}
      </span>
      <Badge variant="outline" className={`text-[9px] ml-auto ${
        isSent ? "border-primary/30 text-primary" : isQueued ? "border-warning/30 text-foreground bg-warning/10" : "border-border"
      }`}>
        {followUp.status}
      </Badge>
    </div>
  );
}

function OutreachEditor({
  outreach,
  client,
  onClose,
}: {
  outreach: Outreach;
  client: Client;
  onClose: () => void;
}) {
  const [subject, setSubject] = useState(outreach.subject ?? "");
  const [message, setMessage] = useState(outreach.message);
  const [attachmentName, setAttachmentName] = useState<string | null>(outreach.attachmentName ?? null);
  const [attachmentData, setAttachmentData] = useState<string | null>(null);
  const update = useUpdateOutreach();
  const applyTemplate = useApplyOutreachTemplate();

  const isEmail = outreach.channel === "email";
  // Default template kind by follow-up depth: 0 = initial dm_variant, 1 = followup1, 2+ = followup2.
  const defaultKind: EmailTemplateKind =
    outreach.followUpNumber === 0
      ? "dm_variant"
      : outreach.followUpNumber === 1
        ? "followup1"
        : "followup2";
  const { data: attachment, isLoading: loadingAttachment } = useOutreachAttachment(
    outreach.id,
    isEmail && !!outreach.attachmentName
  );

  useEffect(() => {
    if (attachment) {
      setAttachmentName(attachment.attachmentName);
      setAttachmentData(attachment.attachmentData);
    }
  }, [attachment]);

  const save = async () => {
    await update.mutateAsync({
      id: outreach.id,
      subject,
      message,
      attachmentName,
      attachmentData,
    });
    toast.success("Saved");
    onClose();
  };

  const copyMessage = () => {
    const content = subject ? `Subject: ${subject}\n\n${message}` : message;
    navigator.clipboard.writeText(content);
    toast.success("Copied to clipboard");
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-2xl">
          {outreach.channel.replace("_", " ")} → {outreach.targetName}
        </DialogTitle>
        <div className="text-xs text-muted-foreground">
          {outreach.targetTitle} · {outreach.targetCompany}
        </div>
      </DialogHeader>

      <div className="space-y-4 mt-2 max-h-[70vh] overflow-y-auto">
        {isEmail ? (
          <div className="flex items-center gap-2 pt-1">
            <TemplatePicker
              kind={defaultKind}
              targetTitle={outreach.targetTitle}
              candidateYears={client.yearsExperience}
              isApplying={applyTemplate.isPending}
              buttonLabel="Apply template"
              variant="outline"
              size="sm"
              onPick={(tpl) =>
                applyTemplate.mutate(
                  { id: outreach.id, templateId: tpl?.id, kind: defaultKind },
                  {
                    onSuccess: (updated) => {
                      setSubject(updated.subject ?? "");
                      setMessage(updated.message);
                      toast.success(tpl ? `Applied "${tpl.name}"` : "Auto-picked template");
                    },
                    onError: (err: Error) => toast.error(err.message || "Failed to apply template"),
                  },
                )
              }
            />
            <span className="text-[10px] text-muted-foreground">
              Replaces subject & message with the template, no AI cost.
            </span>
          </div>
        ) : null}
        {isEmail ? (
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
            className="font-mono text-xs leading-relaxed"
          />
        </div>

        {isEmail ? (
          loadingAttachment ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading attachment…
            </div>
          ) : (
            <CvAttachmentPicker
              client={client}
              attachmentName={attachmentName}
              attachmentData={attachmentData}
              onChange={(n, d) => {
                setAttachmentName(n);
                setAttachmentData(d);
              }}
            />
          )
        ) : null}
      </div>

      <div className="flex justify-between items-center mt-4 pt-4 border-t">
        <Button variant="outline" onClick={copyMessage}>
          Copy message
        </Button>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={update.isPending}>
            {update.isPending ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : null}
            Save
          </Button>
        </div>
      </div>
    </>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    queued: "bg-info/15 text-foreground border-border",
    sent: "bg-primary/15 text-primary border-primary/30",
    replied: "bg-accent/20 text-accent border-accent/40",
    bounced: "bg-destructive/15 text-destructive border-destructive/30",
    scheduled: "bg-warning/15 border-border text-foreground",
  };
  return (
    <Badge variant="outline" className={`${map[status] ?? "border-border"} text-[10px]`}>
      {status}
    </Badge>
  );
}

function ChannelIcon({ channel }: { channel: string }) {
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
  if (channel === "referral_ask") {
    return (
      <div className={`${cls} bg-accent/15 border-accent/30 text-accent`}>
        <Send className="h-4 w-4" />
      </div>
    );
  }
  return (
    <div className={`${cls} bg-secondary/40 border-border text-foreground`}>
      <MessageSquare className="h-4 w-4" />
    </div>
  );
}
