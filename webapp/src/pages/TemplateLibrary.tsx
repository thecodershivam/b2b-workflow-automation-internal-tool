import { useMemo, useState } from "react";
import {
  useTemplates,
  useUpdateTemplate,
  useResetTemplate,
  useDeleteTemplate,
  useCreateTemplate,
} from "@/hooks/useTemplates";
import type { DmCategory, EmailTemplate, EmailTemplateKind, SeniorityBand } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import {
  Pencil,
  RotateCcw,
  Trash2,
  Plus,
  Mail,
  Sparkles,
  Search,
  Loader2,
} from "lucide-react";

const KIND_LABEL: Record<EmailTemplateKind, string> = {
  dm_variant: "Initial pitch",
  followup1: "Follow-up #1 (Day 3)",
  followup2: "Follow-up #2 (Day 7)",
  initial: "Initial",
};

const DM_LABEL: Record<DmCategory, string> = {
  recruiter: "Recruiter",
  hiring_manager: "Hiring manager",
  director_plus: "Director+",
  generic: "Generic",
};

const SENIORITY_LABEL: Record<SeniorityBand, string> = {
  early: "Early career",
  mid: "Mid level",
  senior: "Senior",
  any: "Any",
};

const KINDS: EmailTemplateKind[] = ["dm_variant", "followup1", "followup2"];
const DM_CATS: DmCategory[] = ["recruiter", "hiring_manager", "director_plus", "generic"];
const BANDS: SeniorityBand[] = ["early", "mid", "senior", "any"];

export default function TemplateLibrary() {
  const { data: templates, isPending } = useTemplates();
  const [kindTab, setKindTab] = useState<EmailTemplateKind>("dm_variant");
  const [seniorityFilter, setSeniorityFilter] = useState<SeniorityBand | "all">("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<EmailTemplate | null>(null);
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    if (!templates) return [];
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (t.kind !== kindTab) return false;
      if (seniorityFilter !== "all" && t.seniorityBand !== seniorityFilter) return false;
      if (q) {
        const hay = `${t.name} ${t.subjectTemplate} ${t.bodyTemplate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [templates, kindTab, seniorityFilter, search]);

  // Group by DM category for display
  const grouped = useMemo(() => {
    const out: Record<DmCategory, EmailTemplate[]> = {
      recruiter: [],
      hiring_manager: [],
      director_plus: [],
      generic: [],
    };
    for (const t of filtered) {
      out[t.dmCategory as DmCategory]?.push(t);
    }
    for (const cat of DM_CATS) {
      out[cat].sort((a, b) => {
        const order: Record<string, number> = { early: 0, mid: 1, senior: 2, any: 3 };
        return (order[a.seniorityBand] ?? 9) - (order[b.seniorityBand] ?? 9);
      });
    }
    return out;
  }, [filtered]);

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <header className="flex items-start justify-between mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-display flex items-center gap-2">
            <Mail className="h-6 w-6 text-primary" />
            Outreach template library
          </h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            CV is auto-attached to every email — these templates never ask the recipient to request it.
            Pick the right tone by recipient role and candidate seniority.
          </p>
        </div>
        <Button onClick={() => setCreating(true)} size="sm">
          <Plus className="h-4 w-4 mr-1.5" /> New template
        </Button>
      </header>

      <Tabs value={kindTab} onValueChange={(v) => setKindTab(v as EmailTemplateKind)} className="mb-4">
        <TabsList>
          {KINDS.map((k) => (
            <TabsTrigger key={k} value={k}>
              {KIND_LABEL[k]}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="flex items-center gap-3 mt-4 mb-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search templates…"
              className="pl-9 h-9"
            />
          </div>
          <Select
            value={seniorityFilter}
            onValueChange={(v) => setSeniorityFilter(v as SeniorityBand | "all")}
          >
            <SelectTrigger className="w-44 h-9">
              <SelectValue placeholder="Filter by seniority" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All seniority levels</SelectItem>
              {BANDS.map((b) => (
                <SelectItem key={b} value={b}>
                  {SENIORITY_LABEL[b]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {KINDS.map((k) => (
          <TabsContent key={k} value={k} className="mt-2">
            {isPending ? (
              <div className="flex items-center justify-center py-16 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading templates…
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-16 text-sm text-muted-foreground border-2 border-dashed rounded-lg">
                No templates match the current filters.
              </div>
            ) : (
              <div className="space-y-6">
                {DM_CATS.map((cat) =>
                  grouped[cat].length === 0 ? null : (
                    <section key={cat}>
                      <h2 className="text-[11px] uppercase tracking-widest text-muted-foreground font-medium mb-2 px-1">
                        {DM_LABEL[cat]}
                      </h2>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                        {grouped[cat].map((t) => (
                          <TemplateCard key={t.id} template={t} onEdit={() => setEditing(t)} />
                        ))}
                      </div>
                    </section>
                  )
                )}
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>

      {editing ? (
        <EditDialog template={editing} onClose={() => setEditing(null)} />
      ) : null}
      {creating ? <CreateDialog onClose={() => setCreating(false)} /> : null}
    </div>
  );
}

function TemplateCard({ template, onEdit }: { template: EmailTemplate; onEdit: () => void }) {
  const resetMutation = useResetTemplate();
  const deleteMutation = useDeleteTemplate();
  const { toast } = useToast();

  const handleReset = async () => {
    try {
      await resetMutation.mutateAsync(template.id);
      toast({ title: "Reset to default", description: template.name });
    } catch (err) {
      toast({
        title: "Reset failed",
        description: (err as Error).message,
        variant: "destructive",
      });
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Delete "${template.name}"? This cannot be undone.`)) return;
    try {
      await deleteMutation.mutateAsync(template.id);
      toast({ title: "Deleted", description: template.name });
    } catch (err) {
      toast({
        title: "Delete failed",
        description: (err as Error).message,
        variant: "destructive",
      });
    }
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-sm leading-snug">{template.name}</CardTitle>
            <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
              <Badge variant="secondary" className="text-[9px]">
                {SENIORITY_LABEL[template.seniorityBand as SeniorityBand]}
              </Badge>
              {template.isBuiltIn ? (
                <Badge variant="outline" className="text-[9px] gap-1">
                  <Sparkles className="h-2.5 w-2.5" /> Built-in
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[9px]">
                  Custom
                </Badge>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onEdit}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            {template.isBuiltIn ? (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={handleReset}
                disabled={resetMutation.isPending}
                title="Reset to default"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-destructive hover:text-destructive"
                onClick={handleDelete}
                disabled={deleteMutation.isPending}
                title="Delete"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-0 space-y-2">
        <div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
            Subject
          </div>
          <div className="text-xs font-mono bg-muted/40 rounded p-2 leading-relaxed">
            {template.subjectTemplate}
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
            Body
          </div>
          <div className="text-xs font-mono bg-muted/40 rounded p-2 leading-relaxed whitespace-pre-wrap line-clamp-[10]">
            {template.bodyTemplate}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function EditDialog({ template, onClose }: { template: EmailTemplate; onClose: () => void }) {
  const [name, setName] = useState(template.name);
  const [subject, setSubject] = useState(template.subjectTemplate);
  const [body, setBody] = useState(template.bodyTemplate);
  const update = useUpdateTemplate();
  const { toast } = useToast();

  const handleSave = async () => {
    try {
      await update.mutateAsync({
        id: template.id,
        name,
        subjectTemplate: subject,
        bodyTemplate: body,
      });
      toast({ title: "Saved", description: name });
      onClose();
    } catch (err) {
      toast({
        title: "Save failed",
        description: (err as Error).message,
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => (!o ? onClose() : null)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit template</DialogTitle>
          <DialogDescription className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="outline" className="text-[10px]">
              {KIND_LABEL[template.kind as EmailTemplateKind]}
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              {DM_LABEL[template.dmCategory as DmCategory]}
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              {SENIORITY_LABEL[template.seniorityBand as SeniorityBand]}
            </Badge>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium mb-1 block">Name</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block">Subject</label>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block">Body</label>
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={14}
              className="font-mono text-xs"
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              Available slots: {"{{candidate_name}}, {{candidate_role}}, {{target_first_name}}, {{target_company}}, {{job_title}}, {{original_subject}}"}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={update.isPending}>
            {update.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : null}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<EmailTemplateKind>("dm_variant");
  const [dmCategory, setDmCategory] = useState<DmCategory>("generic");
  const [seniorityBand, setSeniorityBand] = useState<SeniorityBand>("mid");
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const create = useCreateTemplate();
  const { toast } = useToast();

  const handleSave = async () => {
    if (!name.trim() || !subject.trim() || !body.trim()) {
      toast({
        title: "Missing fields",
        description: "Name, subject and body are required.",
        variant: "destructive",
      });
      return;
    }
    try {
      await create.mutateAsync({
        kind,
        dmCategory,
        seniorityBand,
        name,
        subjectTemplate: subject,
        bodyTemplate: body,
      });
      toast({ title: "Template created", description: name });
      onClose();
    } catch (err) {
      toast({
        title: "Create failed",
        description: (err as Error).message,
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => (!o ? onClose() : null)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>New custom template</DialogTitle>
          <DialogDescription>
            Custom templates live alongside built-ins and won't be touched by future seed updates.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium mb-1 block">Kind</label>
              <Select value={kind} onValueChange={(v) => setKind(v as EmailTemplateKind)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {KINDS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {KIND_LABEL[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block">Recipient type</label>
              <Select value={dmCategory} onValueChange={(v) => setDmCategory(v as DmCategory)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DM_CATS.map((d) => (
                    <SelectItem key={d} value={d}>
                      {DM_LABEL[d]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block">Seniority</label>
              <Select value={seniorityBand} onValueChange={(v) => setSeniorityBand(v as SeniorityBand)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BANDS.map((b) => (
                    <SelectItem key={b} value={b}>
                      {SENIORITY_LABEL[b]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block">Name</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Recruiter — Mid level intro (custom)" />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block">Subject</label>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block">Body</label>
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={12}
              className="font-mono text-xs"
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              Slots: {"{{candidate_name}}, {{candidate_role}}, {{target_first_name}}, {{target_company}}, {{job_title}}"}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={create.isPending}>
            {create.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : null}
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
