import { useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useSession } from "@/lib/auth-client";
import {
  useSopToday,
  useToggleSopCheck,
  useSopItems,
  useCreateSopItem,
  useUpdateSopItem,
  useDeleteSopItem,
} from "@/hooks/useSop";
import type { SopItem, SopTodayItem } from "@/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { ListChecks, Loader2, Settings2, Plus, Trash2, Pencil, X } from "lucide-react";

export default function DailySop() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as Record<string, unknown> | undefined)?.role === "admin";
  const { data, isPending } = useSopToday();
  const [editorOpen, setEditorOpen] = useState(false);

  const items = data?.items ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Daily SOP"
        title="Daily SOP"
        subtitle="Your checklist for today — resets each day."
        actions={
          isAdmin ? (
            <Button variant="outline" onClick={() => setEditorOpen(true)}>
              <Settings2 className="h-4 w-4 mr-1.5" />
              Edit steps
            </Button>
          ) : undefined
        }
      />

      <div className="px-6 lg:px-10 py-6 space-y-5 max-w-3xl">
        {isPending ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-12 justify-center">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading checklist…
          </div>
        ) : items.length === 0 ? (
          <Card className="p-10 text-center">
            <ListChecks className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
            <div className="font-medium">No SOP steps yet</div>
            <div className="text-sm text-muted-foreground mt-1">
              {isAdmin
                ? "Add steps with “Edit steps” to build the daily checklist."
                : "Your admin hasn't set up any SOP steps yet."}
            </div>
          </Card>
        ) : (
          <>
            <Card className="p-5">
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="font-medium">Today's progress</span>
                <span className="tabular-nums text-muted-foreground">
                  {data?.doneCount ?? 0} / {data?.total ?? 0} complete
                </span>
              </div>
              <Progress value={data?.pct ?? 0} className="h-2" />
            </Card>

            <div className="space-y-2.5">
              {items.map((item) => (
                <SopRow key={item.id} item={item} />
              ))}
            </div>
          </>
        )}
      </div>

      {isAdmin ? (
        <SopEditorDialog open={editorOpen} onOpenChange={setEditorOpen} />
      ) : null}
    </div>
  );
}

function SopRow({ item }: { item: SopTodayItem }) {
  const toggle = useToggleSopCheck();
  const done = item.status === "done";
  const skipped = item.status === "skipped";

  const handleToggle = () => {
    toggle.mutate({ sopItemId: item.id, status: done ? "pending" : "done" });
  };

  return (
    <div
      className={cn(
        "rounded-lg border border-border p-4 flex items-start gap-3 transition-colors",
        done && "bg-emerald-500/5 border-emerald-200/60",
        skipped && "opacity-60"
      )}
    >
      <Checkbox
        checked={done}
        onCheckedChange={handleToggle}
        disabled={toggle.isPending}
        className="mt-0.5 h-5 w-5"
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={cn("text-sm font-medium", done && "line-through text-muted-foreground")}>
            {item.title}
          </span>
          {skipped ? (
            <Badge variant="outline" className="text-[10px]">
              Skipped
            </Badge>
          ) : null}
        </div>
        {item.description ? (
          <p className={cn("text-xs text-muted-foreground mt-1", done && "line-through")}>
            {item.description}
          </p>
        ) : null}
      </div>

      <div className="shrink-0">
        {skipped ? (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => toggle.mutate({ sopItemId: item.id, status: "pending" })}
            disabled={toggle.isPending}
          >
            Undo
          </Button>
        ) : !done ? (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-muted-foreground"
            onClick={() => toggle.mutate({ sopItemId: item.id, status: "skipped" })}
            disabled={toggle.isPending}
          >
            Skip
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function SopEditorDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { data: items, isPending } = useSopItems();
  const [deleting, setDeleting] = useState<SopItem | null>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Edit SOP steps</DialogTitle>
          <DialogDescription>
            These steps appear on everyone's daily checklist. Built-in steps deactivate when removed.
          </DialogDescription>
        </DialogHeader>

        {isPending ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading steps…
          </div>
        ) : (
          <div className="space-y-2.5">
            {(items ?? []).map((item) => (
              <EditableSopItem key={item.id} item={item} onDelete={() => setDeleting(item)} />
            ))}
            {(items ?? []).length === 0 ? (
              <div className="text-sm text-muted-foreground text-center py-4">
                No steps yet. Add the first one below.
              </div>
            ) : null}
          </div>
        )}

        <AddSopItem nextOrder={(items?.length ?? 0) + 1} />
      </DialogContent>

      {deleting ? (
        <DeleteSopItemDialog item={deleting} onClose={() => setDeleting(null)} />
      ) : null}
    </Dialog>
  );
}

function EditableSopItem({ item, onDelete }: { item: SopItem; onDelete: () => void }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description ?? "");
  const update = useUpdateSopItem();

  const save = async () => {
    try {
      await update.mutateAsync({ id: item.id, title, description });
      toast.success("Step updated");
      setEditing(false);
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const toggleActive = async (active: boolean) => {
    try {
      await update.mutateAsync({ id: item.id, active });
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="rounded-lg border border-border p-3 space-y-2">
      {editing ? (
        <div className="space-y-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Step title" />
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            rows={2}
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              <X className="h-3.5 w-3.5 mr-1" /> Cancel
            </Button>
            <Button size="sm" onClick={save} disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={cn("text-sm font-medium", !item.active && "text-muted-foreground")}>
                {item.title}
              </span>
              {item.isBuiltIn ? (
                <Badge variant="outline" className="text-[10px]">
                  Built-in
                </Badge>
              ) : null}
            </div>
            {item.description ? (
              <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Switch checked={item.active} onCheckedChange={toggleActive} disabled={update.isPending} />
            <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={() => setEditing(true)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
              onClick={onDelete}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function AddSopItem({ nextOrder }: { nextOrder: number }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const create = useCreateSopItem();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await create.mutateAsync({ title, description: description || undefined, order: nextOrder });
      toast.success("Step added");
      setTitle("");
      setDescription("");
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="border-t border-border pt-4 space-y-3">
      <div className="space-y-1.5">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Add a step</Label>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Step title" required />
      </div>
      <Textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Description (optional)"
        rows={2}
      />
      <div className="flex justify-end">
        <Button type="submit" disabled={create.isPending || !title.trim()}>
          <Plus className="h-4 w-4 mr-1" />
          {create.isPending ? "Adding…" : "Add step"}
        </Button>
      </div>
    </form>
  );
}

function DeleteSopItemDialog({ item, onClose }: { item: SopItem; onClose: () => void }) {
  const del = useDeleteSopItem();

  return (
    <AlertDialog open onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove “{item.title}”?</AlertDialogTitle>
          <AlertDialogDescription>
            {item.isBuiltIn
              ? "This built-in step will be deactivated and hidden from checklists."
              : "This step will be permanently deleted."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onClose}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={async () => {
              try {
                await del.mutateAsync(item.id);
                toast.success("Step removed");
                onClose();
              } catch (err) {
                toast.error((err as Error).message);
              }
            }}
          >
            {del.isPending ? "Removing…" : "Remove"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
