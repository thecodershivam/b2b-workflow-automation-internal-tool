import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCvVariants } from "@/hooks/useCv";
import type { Client, CvVariant, StructuredCv } from "@/types";
import { toast } from "sonner";
import {
  Paperclip,
  Upload,
  FileText,
  X,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { pdf } from "@react-pdf/renderer";
import { HarvardCvDocument } from "@/components/cv/HarvardCvTemplate";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(",")[1]);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

interface CvAttachmentPickerProps {
  client: Client;
  attachmentName: string | null;
  attachmentData: string | null;
  onChange: (name: string | null, data: string | null) => void;
  label?: string;
}

export function CvAttachmentPicker({
  client,
  attachmentName,
  attachmentData,
  onChange,
  label = "Attach CV (optional)",
}: CvAttachmentPickerProps) {
  const [attachTab, setAttachTab] = useState("none");
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { data: cvVariants } = useCvVariants(client.id);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const base64 = await fileToBase64(file);
    onChange(file.name, base64);
    toast.success(`Attached: ${file.name}`);
  };

  const handleSelectVariant = async (variant: CvVariant) => {
    if (!variant.structuredCv) {
      toast.error("This CV variant needs to be structured first. Open it in CV Studio and generate the PDF version.");
      return;
    }
    setGeneratingPdf(true);
    try {
      const structured: StructuredCv = JSON.parse(variant.structuredCv);
      const blob = await pdf(<HarvardCvDocument data={structured} />).toBlob();
      const buffer = await blob.arrayBuffer();
      const base64 = btoa(
        new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), "")
      );
      const fileName = `${client.fullName.replace(/\s+/g, "_")}_${variant.variantName.replace(/\s+/g, "_")}.pdf`;
      onChange(fileName, base64);
      toast.success(`CV attached: ${variant.variantName}`);
    } catch {
      toast.error("Failed to generate PDF");
    } finally {
      setGeneratingPdf(false);
    }
  };

  const removeAttachment = () => {
    onChange(null, null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="space-y-2">
      <Label className="text-xs flex items-center gap-1.5">
        <Paperclip className="h-3 w-3" />
        {label}
      </Label>

      {attachmentName ? (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-primary/5 border border-primary/20">
          <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
          <span className="text-sm truncate flex-1">{attachmentName}</span>
          {attachmentData ? (
            <span className="text-[10px] text-muted-foreground">attached</span>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            onClick={removeAttachment}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : (
        <Tabs value={attachTab} onValueChange={setAttachTab}>
          <TabsList className="h-8 bg-secondary/40">
            <TabsTrigger value="none" className="text-xs h-6 px-2">No attachment</TabsTrigger>
            <TabsTrigger value="upload" className="text-xs h-6 px-2">Upload file</TabsTrigger>
            <TabsTrigger value="variant" className="text-xs h-6 px-2">Select CV variant</TabsTrigger>
          </TabsList>

          <TabsContent value="upload" className="mt-2">
            <div
              className="rounded-lg border-2 border-dashed border-muted-foreground/20 hover:border-primary/30 transition-colors p-4 text-center cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-5 w-5 text-muted-foreground mx-auto mb-1" />
              <p className="text-xs text-muted-foreground">Click to upload CV (PDF, DOCX)</p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.doc"
                className="hidden"
                onChange={handleFileUpload}
              />
            </div>
          </TabsContent>

          <TabsContent value="variant" className="mt-2">
            {(cvVariants?.length ?? 0) === 0 ? (
              <p className="text-xs text-muted-foreground p-3 text-center">
                No CV variants generated yet. Generate them in the CV Studio tab first.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[150px] overflow-y-auto">
                {cvVariants!.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className="w-full flex items-center gap-3 p-2.5 rounded-lg border hover:border-primary/30 hover:bg-primary/5 transition-colors text-left"
                    onClick={() => handleSelectVariant(v)}
                    disabled={generatingPdf}
                  >
                    <FileText className="h-4 w-4 text-primary shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">{v.variantName}</div>
                      <div className="text-[10px] text-muted-foreground truncate">
                        {v.targetRole}
                        {v.atsScore ? ` · ATS ${v.atsScore}%` : ""}
                        {!v.structuredCv ? " · Needs PDF generation" : ""}
                      </div>
                    </div>
                    {generatingPdf ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                    ) : null}
                  </button>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
