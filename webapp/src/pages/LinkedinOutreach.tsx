import { useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useSession } from "@/lib/auth-client";
import { useUsers } from "@/hooks/useClients";
import {
  Linkedin,
  Loader2,
  Sparkles,
  ExternalLink,
  Copy,
  Check,
  X,
  ChevronDown,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  useLinkedinTasksToday,
  useGenerateLinkedinTasks,
  useUpdateLinkedinTask,
} from "@/hooks/useLinkedinTasks";
import type { LinkedinTask, LinkedinTasksToday } from "@/types";

export default function LinkedinOutreach() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as Record<string, unknown> | undefined)?.role === "admin";
  const { data: users } = useUsers();
  const [selectedCsmId, setSelectedCsmId] = useState<string>("all");
  const effectiveCsmId = selectedCsmId === "all" ? undefined : selectedCsmId;
  const { data, isLoading } = useLinkedinTasksToday(effectiveCsmId);
  const clients = data ?? [];

  // Clients with pending work float to the top; fully-idle clients sit below.
  const sorted = [...clients].sort(
    (a, b) => b.pendingToday - a.pendingToday || b.tasks.length - a.tasks.length
  );
  const totalPending = clients.reduce((s, c) => s + c.pendingToday, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Outreach"
        title="LinkedIn tasks"
        subtitle="A daily checklist you action by hand. We find the people, draft the notes, and track a safe daily limit — you send each request yourself on LinkedIn."
      />

      <div className="px-6 lg:px-10 py-6 space-y-5">
        {isAdmin && users ? (
          <div className="flex items-center gap-3">
            <Users className="h-4 w-4 text-muted-foreground" />
            <Select value={selectedCsmId} onValueChange={setSelectedCsmId}>
              <SelectTrigger className="w-[220px]">
                <SelectValue placeholder="All users" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All users</SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>
            Nothing here automates LinkedIn. Tasks are generated from decision-makers found on each
            client's job matches who have a LinkedIn profile.
          </span>
        </div>

        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-10 justify-center">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading tasks…
          </div>
        ) : clients.length === 0 ? (
          <Card className="p-10 text-center">
            <Linkedin className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
            <div className="font-medium">No active clients</div>
            <div className="text-sm text-muted-foreground mt-1">
              Activate a client to start generating LinkedIn outreach tasks.
            </div>
          </Card>
        ) : (
          <>
            {totalPending > 0 ? (
              <div className="text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">{totalPending}</span> task
                {totalPending === 1 ? "" : "s"} waiting across {clients.length} client
                {clients.length === 1 ? "" : "s"}.
              </div>
            ) : null}
            {sorted.map((client) => (
              <ClientCard key={client.clientId} client={client} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}

function ClientCard({ client }: { client: LinkedinTasksToday }) {
  const generate = useGenerateLinkedinTasks();
  const atLimit = client.remaining <= 0;

  const pending = client.tasks.filter((t) => t.status === "pending");
  const finished = client.tasks.filter((t) => t.status !== "pending");
  const pct = client.limit > 0 ? Math.min(100, (client.doneToday / client.limit) * 100) : 0;

  const handleGenerate = async () => {
    try {
      const res = await generate.mutateAsync(client.clientId);
      if (res.created.length > 0) {
        toast.success(`${res.created.length} tasks generated for ${client.clientName}`);
      } else {
        toast.info(res.message ?? "No new tasks to generate.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate tasks");
    }
  };

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <Link
            to={`/clients/${client.clientId}`}
            className="font-medium hover:text-primary transition-colors"
          >
            {client.clientName}
          </Link>
          {client.clientRole ? (
            <span className="text-sm text-muted-foreground"> · {client.clientRole}</span>
          ) : null}
          <div className="mt-2 w-56 max-w-full">
            <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
              <span>Today's connections</span>
              <span className="tabular-nums">
                {client.doneToday} / {client.limit}
              </span>
            </div>
            <Progress value={pct} className="h-1.5" />
          </div>
        </div>

        <Button onClick={handleGenerate} disabled={generate.isPending || atLimit} size="sm">
          {generate.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {atLimit ? "Daily limit reached" : pending.length > 0 ? "Generate more" : "Generate tasks"}
        </Button>
      </div>

      {pending.length === 0 && finished.length === 0 ? (
        <div className="text-sm text-muted-foreground mt-4">
          No tasks yet. Click <span className="font-medium text-foreground">Generate tasks</span> to
          draft connection notes from this client's job decision-makers.
        </div>
      ) : null}

      {pending.length > 0 ? (
        <div className="mt-4 space-y-2.5">
          {pending.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </div>
      ) : null}

      {finished.length > 0 ? (
        <Collapsible className="mt-3">
          <CollapsibleTrigger className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
            <ChevronDown className="h-3.5 w-3.5" />
            {finished.length} done / skipped today
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 space-y-2.5">
            {finished.map((task) => (
              <TaskRow key={task.id} task={task} />
            ))}
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </Card>
  );
}

function TaskRow({ task }: { task: LinkedinTask }) {
  const update = useUpdateLinkedinTask();
  const [copied, setCopied] = useState<"note" | "message" | null>(null);
  const done = task.status === "done";
  const skipped = task.status === "skipped";

  const copy = async (kind: "note" | "message", text: string | null | undefined) => {
    if (!text) {
      toast.error("Nothing to copy");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  const setStatus = (status: "done" | "skipped" | "pending") =>
    update.mutate({ id: task.id, status });

  return (
    <div
      className={cn(
        "rounded-lg border border-border p-3.5 transition-colors",
        done && "bg-emerald-500/5 border-emerald-200/60",
        skipped && "opacity-60"
      )}
    >
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-sm">{task.targetName}</span>
            {done ? (
              <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200 text-[10px]">
                Connected
              </Badge>
            ) : null}
            {skipped ? (
              <Badge variant="outline" className="text-[10px]">
                Skipped
              </Badge>
            ) : null}
          </div>
          <div className="text-xs text-muted-foreground">
            {task.targetTitle ? task.targetTitle : "—"}
            {task.targetCompany ? ` · ${task.targetCompany}` : ""}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {task.targetLinkedin ? (
            <a
              href={task.targetLinkedin}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Profile
            </a>
          ) : null}
          {!done && !skipped ? (
            <>
              <Button
                size="sm"
                variant="outline"
                className="h-8"
                onClick={() => setStatus("skipped")}
                disabled={update.isPending}
              >
                <X className="h-3.5 w-3.5" /> Skip
              </Button>
              <Button
                size="sm"
                className="h-8"
                onClick={() => setStatus("done")}
                disabled={update.isPending}
              >
                <Check className="h-3.5 w-3.5" /> Done
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              className="h-8 text-xs"
              onClick={() => setStatus("pending")}
              disabled={update.isPending}
            >
              Undo
            </Button>
          )}
        </div>
      </div>

      {!skipped && (task.connectionNote || task.firstMessage) ? (
        <div className="mt-3 space-y-2">
          {task.connectionNote ? (
            <NoteBlock
              label="Connection note"
              hint={`${task.connectionNote.length}/300`}
              text={task.connectionNote}
              copied={copied === "note"}
              onCopy={() => copy("note", task.connectionNote)}
            />
          ) : null}
          {task.firstMessage ? (
            <NoteBlock
              label="First message (after they accept)"
              text={task.firstMessage}
              copied={copied === "message"}
              onCopy={() => copy("message", task.firstMessage)}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function NoteBlock({
  label,
  hint,
  text,
  copied,
  onCopy,
}: {
  label: string;
  hint?: string;
  text: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="rounded-md bg-muted/50 p-2.5">
      <div className="flex items-center justify-between mb-1">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
          {hint ? <span className="ml-1.5 font-normal normal-case tracking-normal">{hint}</span> : null}
        </div>
        <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={onCopy}>
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="text-sm whitespace-pre-wrap leading-relaxed">{text}</p>
    </div>
  );
}
