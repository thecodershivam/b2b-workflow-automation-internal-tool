import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCreateOutreach } from "@/hooks/useOutreach";
import { useSendOutreach } from "@/hooks/useGmail";
import type { Client } from "@/types";
import { toast } from "sonner";
import { PenLine, Send, Save, Loader2 } from "lucide-react";
import { CvAttachmentPicker } from "./CvAttachmentPicker";

interface ComposeEmailDialogProps {
  client: Client;
}

export function ComposeEmailDialog({ client }: ComposeEmailDialogProps) {
  const [open, setOpen] = useState(false);
  const [targetEmail, setTargetEmail] = useState("");
  const [targetName, setTargetName] = useState("");
  const [targetTitle, setTargetTitle] = useState("");
  const [targetCompany, setTargetCompany] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentData, setAttachmentData] = useState<string | null>(null);

  const createOutreach = useCreateOutreach();
  const sendOutreach = useSendOutreach();

  const reset = () => {
    setTargetEmail("");
    setTargetName("");
    setTargetTitle("");
    setTargetCompany("");
    setSubject("");
    setMessage("");
    setAttachmentName(null);
    setAttachmentData(null);
  };

  const isValid = targetEmail.trim() && targetName.trim() && subject.trim() && message.trim();

  const handleSaveDraft = async () => {
    const result = await createOutreach.mutateAsync({
      clientId: client.id,
      channel: "email",
      targetName: targetName.trim(),
      targetEmail: targetEmail.trim(),
      targetTitle: targetTitle.trim() || undefined,
      targetCompany: targetCompany.trim() || undefined,
      subject: subject.trim(),
      message: message.trim(),
      attachmentName: attachmentName ?? undefined,
      attachmentData: attachmentData ?? undefined,
    });
    toast.success("Saved as draft in queue");
    reset();
    setOpen(false);
    return result;
  };

  const handleSendNow = async () => {
    try {
      const created = await createOutreach.mutateAsync({
        clientId: client.id,
        channel: "email",
        targetName: targetName.trim(),
        targetEmail: targetEmail.trim(),
        targetTitle: targetTitle.trim() || undefined,
        targetCompany: targetCompany.trim() || undefined,
        subject: subject.trim(),
        message: message.trim(),
        attachmentName: attachmentName ?? undefined,
        attachmentData: attachmentData ?? undefined,
      });
      await sendOutreach.mutateAsync(created.id);
      toast.success("Email sent successfully! Follow-ups will be auto-scheduled.");
      reset();
      setOpen(false);
    } catch (err) {
      toast.error((err as Error).message ?? "Failed to send email");
    }
  };

  const isBusy = createOutreach.isPending || sendOutreach.isPending;

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) reset(); }}>
      <DialogTrigger asChild>
        <Button size="sm">
          <PenLine className="h-3.5 w-3.5 mr-1.5" />
          Compose email
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Compose email</DialogTitle>
          <p className="text-xs text-muted-foreground">
            Send manually from {client.fullName}'s connected Gmail
          </p>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">To (email) *</Label>
              <Input
                placeholder="recipient@company.com"
                value={targetEmail}
                onChange={(e) => setTargetEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Recipient name *</Label>
              <Input
                placeholder="Jane Doe"
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Title</Label>
              <Input
                placeholder="HR Manager"
                value={targetTitle}
                onChange={(e) => setTargetTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Company</Label>
              <Input
                placeholder="Google"
                value={targetCompany}
                onChange={(e) => setTargetCompany(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Subject *</Label>
            <Input
              placeholder="Application for Senior Software Engineer"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Message *</Label>
            <Textarea
              placeholder="Write your email message here..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={10}
              className="font-mono text-xs leading-relaxed"
            />
          </div>

          <CvAttachmentPicker
            client={client}
            attachmentName={attachmentName}
            attachmentData={attachmentData}
            onChange={(n, d) => {
              setAttachmentName(n);
              setAttachmentData(d);
            }}
          />
        </div>

        <div className="flex justify-end items-center gap-2 mt-4 pt-4 border-t">
          <Button variant="outline" onClick={handleSaveDraft} disabled={!isValid || isBusy}>
            {createOutreach.isPending ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5 mr-1.5" />
            )}
            Save as draft
          </Button>
          <Button onClick={handleSendNow} disabled={!isValid || isBusy}>
            {sendOutreach.isPending ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5 mr-1.5" />
            )}
            Send now
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
