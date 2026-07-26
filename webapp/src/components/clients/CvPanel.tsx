import { useState, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useCvVariants,
  useGenerateCvVariant,
  useParseCv,
  useUploadAndParseCv,
  useStructureCv,
  type CvVariantAngle,
} from "@/hooks/useCv";
import type { Client, StructuredCv, CvVariant } from "@/types";
import { toast } from "sonner";
import {
  Sparkles,
  FileText,
  Eye,
  Copy,
  Upload,
  Download,
  Loader2,
} from "lucide-react";
import { CvPreview } from "@/components/cv/CvPreview";
import { normalizeStructuredCv } from "@/components/cv/normalizeCv";
import { pdf } from "@react-pdf/renderer";
import { HarvardCvDocument } from "@/components/cv/HarvardCvTemplate";

const ANGLE_LABELS: Record<CvVariantAngle, string> = {
  leadership: "Leadership-focused",
  ic_depth: "IC technical depth",
  generalist: "Generalist / balanced",
  target_role: "Target-role tuned",
};

const ANGLE_HINTS: Record<CvVariantAngle, string> = {
  leadership: "Team scope, strategy, P&L",
  ic_depth: "Hands-on craft, technical depth",
  generalist: "Balanced breadth & adaptability",
  target_role: "Tuned to primary target role",
};

const ANGLE_ORDER: CvVariantAngle[] = ["leadership", "ic_depth", "generalist", "target_role"];

function parseStructuredCv(raw?: string | null): StructuredCv | null {
  if (!raw) return null;
  try {
    return normalizeStructuredCv(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function CvPanel({ client }: { client: Client }) {
  const [cvText, setCvText] = useState("");
  const [showOriginal, setShowOriginal] = useState(false);
  const { data: variants, isPending } = useCvVariants(client.id);
  const parse = useParseCv();
  const generate = useGenerateCvVariant();
  const [generatingAngle, setGeneratingAngle] = useState<CvVariantAngle | null>(null);
  const uploadParse = useUploadAndParseCv();
  const [previewId, setPreviewId] = useState<string | null>(null);

  const previewVariant = variants?.find((v) => v.id === previewId);

  const handleUpload = async () => {
    if (cvText.length < 20) {
      toast.error("CV text too short");
      return;
    }
    try {
      await parse.mutateAsync({ cvText, clientId: client.id });
      toast.success("CV uploaded and parsed");
      setCvText("");
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const handleGenerate = async (angle: CvVariantAngle) => {
    setGeneratingAngle(angle);
    try {
      await generate.mutateAsync({ clientId: client.id, angle });
      toast.success(`${ANGLE_LABELS[angle]} variant generated`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setGeneratingAngle(null);
    }
  };

  const parsedCv = client.parsedCv
    ? (() => {
        try {
          return JSON.parse(client.parsedCv) as { skills?: string[]; summary?: string };
        } catch {
          return null;
        }
      })()
    : null;

  return (
    <div className="space-y-5">
      {/* Upload */}
      <Card className="p-5">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h3 className="font-display text-2xl">Original CV</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Paste the candidate's CV text. AI parses it into structured profile data.
            </p>
          </div>
          {parsedCv ? (
            <Badge variant="outline" className="bg-success/15 border-success/40 text-foreground">
              Parsed
            </Badge>
          ) : null}
        </div>

        {parsedCv ? (
          <div className="space-y-3">
            {parsedCv.summary ? (
              <p className="text-sm text-foreground leading-relaxed border-l-2 border-primary/60 pl-4">
                {parsedCv.summary}
              </p>
            ) : null}
            {parsedCv.skills && parsedCv.skills.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {parsedCv.skills.slice(0, 18).map((s) => (
                  <span
                    key={s}
                    className="text-[10px] px-2 py-0.5 rounded bg-secondary/60 text-foreground border border-border"
                  >
                    {s}
                  </span>
                ))}
              </div>
            ) : null}
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowOriginal(true)}>
                <Eye className="h-3.5 w-3.5 mr-1.5" />
                View full CV
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowOriginal(true)}>
                Replace CV
              </Button>
            </div>
          </div>
        ) : (
          <Tabs defaultValue="upload" className="space-y-3">
            <TabsList>
              <TabsTrigger value="upload">Upload PDF</TabsTrigger>
              <TabsTrigger value="paste">Paste text</TabsTrigger>
            </TabsList>
            <TabsContent value="upload">
              <div className="border-2 border-dashed border-border rounded-lg p-8 text-center">
                <Upload className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground mb-3">Drop a PDF or click to upload</p>
                <input
                  type="file"
                  accept=".pdf"
                  className="hidden"
                  id="cv-upload"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      try {
                        await uploadParse.mutateAsync({ file, clientId: client.id });
                        toast.success("CV uploaded and parsed");
                      } catch (err) {
                        toast.error((err as Error).message);
                      }
                    }
                  }}
                />
                <Button variant="outline" onClick={() => document.getElementById("cv-upload")?.click()} disabled={uploadParse.isPending}>
                  {uploadParse.isPending ? "Parsing..." : "Choose PDF"}
                </Button>
              </div>
            </TabsContent>
            <TabsContent value="paste">
              <div className="space-y-3">
                <Textarea
                  value={cvText}
                  onChange={(e) => setCvText(e.target.value)}
                  rows={10}
                  placeholder="Paste the full CV text here..."
                  className="font-mono text-xs"
                />
                <Button onClick={handleUpload} disabled={parse.isPending}>
                  {parse.isPending ? "Parsing with AI..." : "Upload & parse CV"}
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        )}
      </Card>

      {/* Generate */}
      <Card className="p-5">
        <div className="mb-4">
          <h3 className="font-display text-2xl">ATS-optimized variants</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Pick a positioning angle to generate. Each variant is created independently — you decide which ones the candidate needs.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 mb-4">
          {ANGLE_ORDER.map((angle) => {
            const existing = variants?.find((v) => v.variantName === ANGLE_LABELS[angle]);
            const isThisGenerating = generatingAngle === angle;
            const isDisabled = !parsedCv || generate.isPending;
            return (
              <Button
                key={angle}
                variant={existing ? "outline" : "default"}
                onClick={() => handleGenerate(angle)}
                disabled={isDisabled}
                className="h-auto py-3 px-3 flex flex-col items-start gap-0.5 text-left whitespace-normal"
              >
                <div className="flex items-center gap-1.5 w-full">
                  {isThisGenerating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="text-sm font-medium">{ANGLE_LABELS[angle]}</span>
                  {existing ? (
                    <span className="ml-auto text-[10px] uppercase tracking-widest text-muted-foreground">
                      Regen
                    </span>
                  ) : null}
                </div>
                <span className="text-[11px] font-normal opacity-75">
                  {isThisGenerating ? "Generating…" : ANGLE_HINTS[angle]}
                </span>
              </Button>
            );
          })}
        </div>

        {!parsedCv ? (
          <p className="text-sm text-muted-foreground">Upload a CV first.</p>
        ) : isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : variants && variants.length > 0 ? (
          <div className="grid md:grid-cols-2 gap-3">
            {variants.map((v) => {
              const highlights = (() => {
                try {
                  return JSON.parse(v.highlights ?? "[]") as string[];
                } catch {
                  return [];
                }
              })();
              return (
                <div
                  key={v.id}
                  className="rounded-lg border border-border bg-secondary/20 p-4 hover:border-primary/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                        {v.targetRole}
                      </div>
                      <div className="font-display text-xl mt-0.5">{v.variantName}</div>
                    </div>
                    {v.atsScore !== null && v.atsScore !== undefined ? (
                      <div className="text-right">
                        <div className="font-mono text-2xl text-primary">{v.atsScore}</div>
                        <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                          ATS score
                        </div>
                      </div>
                    ) : null}
                  </div>
                  {highlights.length > 0 ? (
                    <ul className="text-xs text-muted-foreground space-y-1 mb-3">
                      {highlights.slice(0, 3).map((h, i) => (
                        <li key={i} className="flex gap-1.5">
                          <span className="text-primary mt-0.5">▸</span>
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => setPreviewId(v.id)}
                    >
                      <FileText className="h-3.5 w-3.5 mr-1.5" />
                      View CV
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No variants yet. Pick an angle above to generate one.
          </p>
        )}
      </Card>

      {/* Preview modal */}
      {previewVariant ? (
        <CvPreviewModal
          variant={previewVariant}
          onClose={() => setPreviewId(null)}
        />
      ) : null}

      <Dialog open={showOriginal} onOpenChange={setShowOriginal}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Original CV</DialogTitle>
          </DialogHeader>
          <Textarea
            value={cvText || ""}
            onChange={(e) => setCvText(e.target.value)}
            rows={20}
            placeholder="Paste new CV text to replace…"
            className="font-mono text-xs"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowOriginal(false)}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                await handleUpload();
                setShowOriginal(false);
              }}
              disabled={!cvText || parse.isPending}
            >
              Replace & parse
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CvPreviewModal({
  variant,
  onClose,
}: {
  variant: CvVariant;
  onClose: () => void;
}) {
  const structureCv = useStructureCv();
  const structured = parseStructuredCv(variant.structuredCv);
  const [downloading, setDownloading] = useState(false);
  const [viewMode, setViewMode] = useState<string>(structured ? "formatted" : "text");

  const handleStructure = async () => {
    try {
      await structureCv.mutateAsync(variant.id);
      toast.success("CV structured for PDF - reopen to view");
      onClose();
    } catch (err) {
      toast.error((err as Error).message ?? "Failed to structure CV");
    }
  };

  const handleDownloadPdf = useCallback(async () => {
    if (!structured) return;
    setDownloading(true);
    try {
      const blob = await pdf(<HarvardCvDocument data={structured} />).toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${structured.fullName.replace(/\s+/g, "_")}_CV.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("PDF downloaded");
    } catch (err) {
      const msg = (err as Error)?.message ?? String(err);
      toast.error(`PDF failed: ${msg.slice(0, 140)}`);
      console.error("[PDF] generation error:", err);
    } finally {
      setDownloading(false);
    }
  }, [structured]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {variant.variantName} · {variant.targetRole}
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2 flex-wrap">
          {structured ? (
            <>
              <Button
                size="sm"
                onClick={handleDownloadPdf}
                disabled={downloading}
              >
                {downloading ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                )}
                {downloading ? "Generating PDF…" : "Download PDF"}
              </Button>
              <Tabs value={viewMode} onValueChange={setViewMode} className="ml-auto">
                <TabsList className="h-8">
                  <TabsTrigger value="formatted" className="text-xs h-6 px-3">
                    Formatted
                  </TabsTrigger>
                  <TabsTrigger value="text" className="text-xs h-6 px-3">
                    Raw text
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </>
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={handleStructure}
              disabled={structureCv.isPending}
            >
              {structureCv.isPending ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              )}
              {structureCv.isPending ? "Structuring…" : "Generate PDF version"}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              navigator.clipboard.writeText(variant.cvContent);
              toast.success("Copied to clipboard");
            }}
          >
            <Copy className="h-3.5 w-3.5 mr-1.5" />
            Copy text
          </Button>
        </div>

        {structured && viewMode === "formatted" ? (
          <div className="mt-2 border rounded-lg overflow-hidden bg-white">
            <CvPreview data={structured} />
          </div>
        ) : (
          <pre className="whitespace-pre-wrap font-mono text-xs bg-secondary/30 p-4 rounded-lg border border-border leading-relaxed mt-2">
            {variant.cvContent}
          </pre>
        )}
      </DialogContent>
    </Dialog>
  );
}
