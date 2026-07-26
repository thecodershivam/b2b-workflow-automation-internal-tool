import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  useLinkedinAudits,
  useGenerateLinkedinAudit,
  useScrapeLinkedinProfile,
  useLinkedinReports,
  usePublishLinkedinReport,
} from "@/hooks/useLinkedin";
import type { Client, ScrapedLinkedinProfile } from "@/types";
import { toast } from "sonner";
import {
  Sparkles,
  Linkedin,
  Copy,
  CheckCircle2,
  Download,
  AlertCircle,
  ExternalLink,
  Share2,
  Eye,
} from "lucide-react";
import { ApiError } from "@/lib/api";

export function LinkedInPanel({ client }: { client: Client }) {
  const { data: audits } = useLinkedinAudits(client.id);
  const generate = useGenerateLinkedinAudit();
  const scrape = useScrapeLinkedinProfile();
  const publish = usePublishLinkedinReport();
  const [profileUrl, setProfileUrl] = useState(client.linkedinUrl ?? "");
  const [currentHeadline, setCurrentHeadline] = useState("");
  const [currentAbout, setCurrentAbout] = useState("");
  const [scraped, setScraped] = useState<ScrapedLinkedinProfile | null>(null);
  const [approvalUrl, setApprovalUrl] = useState<string | null>(null);

  const latest = audits?.[0];
  const { data: reports } = useLinkedinReports(latest?.id);
  const latestReport = reports?.[0];

  const handlePublish = async () => {
    if (!latest) return;
    try {
      await publish.mutateAsync(latest.id);
      toast.success("Report published, share link ready");
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const shareUrl = latestReport
    ? `${window.location.origin}/share/linkedin/${latestReport.shareToken}`
    : "";

  const handlePullProfile = async () => {
    if (!profileUrl) {
      toast.error("Add LinkedIn URL");
      return;
    }
    setApprovalUrl(null);
    try {
      const profile = await scrape.mutateAsync({ clientId: client.id, profileUrl });
      setScraped(profile);
      if (profile.headline) setCurrentHeadline(profile.headline);
      if (profile.about) setCurrentAbout(profile.about);
      toast.success("Profile pulled — review then generate audit");
    } catch (err) {
      if (err instanceof ApiError) {
        const data = err.data as { code?: string; approvalUrl?: string } | undefined;
        if (data?.code === "APIFY_APPROVAL_REQUIRED" && data.approvalUrl) {
          setApprovalUrl(data.approvalUrl);
          toast.error("One-time Apify approval needed — click the link below");
          return;
        }
      }
      toast.error((err as Error).message);
    }
  };

  const handleGenerate = async () => {
    if (!profileUrl) {
      toast.error("Add LinkedIn URL");
      return;
    }
    try {
      await generate.mutateAsync({
        clientId: client.id,
        profileUrl,
        currentHeadline: currentHeadline || undefined,
        currentAbout: currentAbout || undefined,
        useScrapedProfile: !!scraped,
      });
      toast.success(scraped ? "Rebuild generated from live profile" : "LinkedIn rebuild ready");
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const keywords = (() => {
    try {
      return JSON.parse(latest?.keywordsAdded ?? "[]") as string[];
    } catch {
      return [];
    }
  })();

  const improvements = (() => {
    try {
      return JSON.parse(latest?.improvements ?? "[]") as string[];
    } catch {
      return [];
    }
  })();

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <h3 className="font-display text-2xl">LinkedIn rebuild</h3>
        <p className="text-xs text-muted-foreground mt-1 mb-4">
          Paste client's profile data. AI returns a complete rebuild scored against their target roles.
        </p>

        <div className="space-y-3">
          <Field label="LinkedIn URL">
            <div className="flex gap-2">
              <Input
                value={profileUrl}
                onChange={(e) => setProfileUrl(e.target.value)}
                placeholder="linkedin.com/in/…"
                className="flex-1"
              />
              <Button
                variant="outline"
                onClick={handlePullProfile}
                disabled={scrape.isPending || !profileUrl}
              >
                <Download className="h-4 w-4 mr-1.5" />
                {scrape.isPending ? "Pulling…" : scraped ? "Re-pull" : "Pull live profile"}
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1.5">
              Recommended: pull the live profile so the audit critiques their actual headline, About, and experience — not generic advice.
            </p>
          </Field>

          {approvalUrl ? (
            <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-300 rounded-md p-3">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-amber-700" />
              <div className="flex-1 space-y-2">
                <div className="font-medium">One-time Apify setup required</div>
                <p>
                  The LinkedIn profile scraper actor needs a one-time approval in your Apify account.
                  Click the button below, hit “Approve” on the Apify page, then come back and retry.
                </p>
                <a
                  href={approvalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Approve in Apify console
                </a>
              </div>
            </div>
          ) : null}

          {scraped ? (
            <ScrapedPreview profile={scraped} />
          ) : (
            <div className="flex items-start gap-2 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-2.5">
              <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span>
                Without a live pull, the audit only sees what you paste below — it cannot read the actual profile.
              </span>
            </div>
          )}

          <Field label={scraped ? "Headline (from live profile — editable)" : "Current headline (optional)"}>
            <Input
              value={currentHeadline}
              onChange={(e) => setCurrentHeadline(e.target.value)}
              placeholder="What's on their profile now"
            />
          </Field>
          <Field label={scraped ? "About (from live profile — editable)" : "Current 'About' section (optional)"}>
            <Textarea
              value={currentAbout}
              onChange={(e) => setCurrentAbout(e.target.value)}
              rows={4}
              placeholder="Paste their current About section…"
            />
          </Field>
          <Button onClick={handleGenerate} disabled={generate.isPending}>
            <Sparkles className="h-4 w-4 mr-1.5" />
            {generate.isPending
              ? "Auditing…"
              : latest
                ? scraped ? "Re-audit from live profile" : "Re-audit"
                : scraped ? "Generate audit from live profile" : "Generate audit"}
          </Button>
        </div>
      </Card>

      {latest ? (
        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Audit result
              </div>
              <h3 className="font-display text-2xl mt-0.5">Rebuild draft</h3>
            </div>
            <div className="text-right">
              <div className="font-display text-5xl text-primary leading-none">
                {latest.overallScore}
              </div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1">
                Profile score
              </div>
            </div>
          </div>

          <div className="p-5 space-y-5">
            <Section title="New headline" onCopy={latest.newHeadline ?? ""}>
              <p className="text-sm bg-secondary/30 rounded-lg p-3 border border-border">
                {latest.newHeadline}
              </p>
            </Section>

            <Section title="New About section" onCopy={latest.newAbout ?? ""}>
              <div className="text-sm bg-secondary/30 rounded-lg p-4 border border-border whitespace-pre-wrap leading-relaxed">
                {latest.newAbout}
              </div>
            </Section>

            <Section title="Experience rewrite" onCopy={latest.newExperience ?? ""}>
              <div className="text-sm bg-secondary/30 rounded-lg p-4 border border-border whitespace-pre-wrap leading-relaxed">
                {latest.newExperience}
              </div>
            </Section>

            {keywords.length > 0 ? (
              <div>
                <h4 className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
                  Keywords added
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {keywords.map((k) => (
                    <span
                      key={k}
                      className="text-[11px] px-2 py-0.5 rounded bg-primary/15 text-primary border border-primary/30"
                    >
                      {k}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {improvements.length > 0 ? (
              <div>
                <h4 className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
                  What changed
                </h4>
                <ul className="space-y-1.5">
                  {improvements.map((imp, i) => (
                    <li key={i} className="text-sm flex gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                      <span>{imp}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="border-t border-border pt-4 -mx-5 px-5 -mb-5 pb-5 bg-gradient-to-b from-primary/5 to-transparent">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <h4 className="font-display text-lg leading-tight">Client deliverable</h4>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Publish a branded share link the client can read in their browser or print as PDF.
                  </p>
                </div>
                <Button
                  onClick={handlePublish}
                  disabled={publish.isPending}
                  size="sm"
                >
                  <Share2 className="h-3.5 w-3.5 mr-1.5" />
                  {publish.isPending
                    ? "Publishing…"
                    : latestReport
                      ? "Re-publish"
                      : "Publish report"}
                </Button>
              </div>

              {latestReport ? (
                <div className="rounded-lg border border-primary/30 bg-background p-3 space-y-2">
                  <div className="flex items-center gap-2 text-xs">
                    <Input
                      readOnly
                      value={shareUrl}
                      className="h-8 text-xs font-mono"
                      onFocus={(e) => e.currentTarget.select()}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8"
                      onClick={() => {
                        navigator.clipboard.writeText(shareUrl);
                        toast.success("Share link copied");
                      }}
                    >
                      <Copy className="h-3 w-3 mr-1" />
                      Copy
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8"
                      onClick={() => window.open(shareUrl, "_blank", "noopener,noreferrer")}
                    >
                      <ExternalLink className="h-3 w-3 mr-1" />
                      Open
                    </Button>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3 w-3" />
                      {latestReport.viewCount} {latestReport.viewCount === 1 ? "view" : "views"}
                    </span>
                    <span>
                      Published {new Date(latestReport.publishedAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </Card>
      ) : (
        <Card className="p-10 text-center">
          <Linkedin className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
          <div className="font-display text-2xl mb-1">No audit yet</div>
          <p className="text-sm text-muted-foreground">
            Run the audit above to generate a complete profile rebuild.
          </p>
        </Card>
      )}
    </div>
  );
}

function ScrapedPreview({ profile }: { profile: ScrapedLinkedinProfile }) {
  const expCount = profile.experiences.length;
  const eduCount = profile.education.length;
  const skillCount = profile.skills.length;

  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
        <div className="text-xs font-medium">
          Live profile pulled{profile.fullName ? ` — ${profile.fullName}` : ""}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 text-[11px]">
        <Stat label="Experiences" value={expCount} />
        <Stat label="Education" value={eduCount} />
        <Stat label="Skills" value={skillCount} />
      </div>
      {profile.headline ? (
        <div className="text-[11px]">
          <span className="text-muted-foreground">Headline: </span>
          <span className="text-foreground line-clamp-2">{profile.headline}</span>
        </div>
      ) : (
        <div className="text-[11px] text-amber-700">No headline on profile</div>
      )}
      {profile.about ? (
        <div className="text-[11px]">
          <span className="text-muted-foreground">About preview: </span>
          <span className="text-foreground line-clamp-2">{profile.about.slice(0, 200)}</span>
        </div>
      ) : (
        <div className="text-[11px] text-amber-700">About section is blank</div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-background/60 border border-border px-2 py-1">
      <div className="text-foreground font-medium">{value}</div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function Section({
  title,
  children,
  onCopy,
}: {
  title: string;
  children: React.ReactNode;
  onCopy?: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-[10px] uppercase tracking-widest text-muted-foreground">{title}</h4>
        {onCopy ? (
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs"
            onClick={() => {
              navigator.clipboard.writeText(onCopy);
              toast.success("Copied");
            }}
          >
            <Copy className="h-3 w-3 mr-1" />
            Copy
          </Button>
        ) : null}
      </div>
      {children}
    </div>
  );
}
