import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  useClientGmails,
  useAddGmail,
  useTestGmail,
  useUpdateGmail,
  useDeleteGmail,
} from "@/hooks/useGmail";
import { toast } from "sonner";
import {
  Mail,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Star,
  Zap,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";

export function GmailConnectionCard({ clientId }: { clientId: string }) {
  const { data: gmails, isLoading } = useClientGmails(clientId);
  const addGmail = useAddGmail();
  const testGmail = useTestGmail();
  const updateGmail = useUpdateGmail();
  const deleteGmail = useDeleteGmail();

  const [showForm, setShowForm] = useState(false);
  const [email, setEmail] = useState("");
  const [appPassword, setAppPassword] = useState("");
  const [label, setLabel] = useState("");
  const [testingId, setTestingId] = useState<string | null>(null);

  const handleAdd = async () => {
    if (!email || !appPassword) {
      toast.error("Email and App Password are required");
      return;
    }
    if (appPassword.replace(/\s/g, "").length !== 16) {
      toast.error("App Password must be 16 characters (spaces are removed)");
      return;
    }
    try {
      await addGmail.mutateAsync({
        clientId,
        email,
        appPassword: appPassword.replace(/\s/g, ""),
        label: label || undefined,
      });
      toast.success("Gmail added successfully");
      setEmail("");
      setAppPassword("");
      setLabel("");
      setShowForm(false);
    } catch (err) {
      toast.error((err as Error).message ?? "Failed to add Gmail");
    }
  };

  const handleTest = async (id: string) => {
    setTestingId(id);
    try {
      await testGmail.mutateAsync(id);
      toast.success("Connection verified successfully!");
    } catch (err) {
      toast.error((err as Error).message ?? "SMTP connection failed");
    } finally {
      setTestingId(null);
    }
  };

  const handleSetDefault = async (id: string) => {
    await updateGmail.mutateAsync({ id, isDefault: true });
    toast.success("Default Gmail updated");
  };

  const handleDelete = async (id: string) => {
    await deleteGmail.mutateAsync(id);
    toast.success("Gmail removed");
  };

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-display text-xl flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Connected Gmail accounts
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            Used to send outreach emails from the client's own Gmail via SMTP.
          </p>
        </div>
        {!showForm ? (
          <Button variant="outline" size="sm" onClick={() => setShowForm(true)}>
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            Connect Gmail
          </Button>
        ) : null}
      </div>

      {/* Add Gmail form */}
      {showForm ? (
        <div className="rounded-lg border border-dashed border-primary/30 bg-primary/5 p-4 mb-4 space-y-3">
          <div className="grid md:grid-cols-2 gap-3">
            <Input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="client@gmail.com"
              type="email"
            />
            <Input
              value={appPassword}
              onChange={(e) => setAppPassword(e.target.value)}
              placeholder="16-character app password"
              type="password"
            />
          </div>
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (optional, e.g. 'Cold outreach', 'Follow-ups')"
          />
          <div className="flex items-center justify-between">
            <a
              href="https://myaccount.google.com/apppasswords"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-muted-foreground hover:text-primary flex items-center gap-1"
            >
              How to get an App Password
              <ExternalLink className="h-3 w-3" />
            </a>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowForm(false);
                  setEmail("");
                  setAppPassword("");
                  setLabel("");
                }}
              >
                Cancel
              </Button>
              <Button size="sm" onClick={handleAdd} disabled={addGmail.isPending}>
                {addGmail.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5 mr-1.5" />
                )}
                Add
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Gmail accounts list */}
      {isLoading ? (
        <div className="text-sm text-muted-foreground py-4 text-center">Loading...</div>
      ) : !gmails?.length ? (
        <div className="text-sm text-muted-foreground py-6 text-center border border-dashed rounded-lg">
          No Gmail accounts connected yet. Click "Connect Gmail" to add one.
        </div>
      ) : (
        <div className="space-y-2">
          {gmails.map((g) => (
            <div
              key={g.id}
              className={cn(
                "flex items-center gap-3 p-3 rounded-lg border transition-all",
                g.isDefault ? "border-primary/30 bg-primary/5" : "border-border"
              )}
            >
              <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium truncate">{g.email}</span>
                  {g.isDefault ? (
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                      <Star className="h-2.5 w-2.5 mr-0.5" />
                      Default
                    </Badge>
                  ) : null}
                  {g.label ? (
                    <Badge variant="outline" className="text-[10px]">
                      {g.label}
                    </Badge>
                  ) : null}
                </div>
                <div className="flex items-center gap-1 mt-0.5">
                  {g.verifiedAt ? (
                    <span className="text-[10px] text-green-600 flex items-center gap-0.5">
                      <CheckCircle2 className="h-3 w-3" />
                      Verified
                    </span>
                  ) : (
                    <span className="text-[10px] text-amber-600 flex items-center gap-0.5">
                      <AlertCircle className="h-3 w-3" />
                      Not verified
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => handleTest(g.id)}
                  disabled={testingId === g.id}
                >
                  {testingId === g.id ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Zap className="h-3 w-3 mr-1" />
                  )}
                  Test
                </Button>
                {!g.isDefault ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => handleSetDefault(g.id)}
                  >
                    <Star className="h-3 w-3 mr-1" />
                    Set default
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                  onClick={() => handleDelete(g.id)}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
