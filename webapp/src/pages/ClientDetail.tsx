import { useParams, useSearchParams } from "react-router-dom";
import { useClient } from "@/hooks/useClients";
import { ClientHeader } from "@/components/clients/ClientHeader";
import { PreferencesPanel } from "@/components/clients/PreferencesPanel";
import { CvPanel } from "@/components/clients/CvPanel";
import { JobsPanel } from "@/components/clients/JobsPanel";
import { OutreachPanel } from "@/components/clients/OutreachPanel";
import { LinkedInPanel } from "@/components/clients/LinkedInPanel";
import { OnboardingPanel } from "@/components/clients/OnboardingPanel";
import { ActivityPanel } from "@/components/clients/ActivityPanel";
import { JobSearchStudioPanel } from "@/components/clients/JobSearchStudioPanel";
import { WeeklyReportsPanel } from "@/components/clients/WeeklyReportsPanel";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { CsvJobsPanel } from "@/components/clients/CsvJobsPanel";
import { AppliedJobsPanel } from "@/components/clients/AppliedJobsPanel";
import { FileSpreadsheet } from "lucide-react";
import { CheckCircle2 } from "lucide-react";

export default function ClientDetail() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") ?? "overview";
  const { data: client, isPending, error } = useClient(id);

  if (isPending) {
    return (
      <div className="p-10 text-sm text-muted-foreground">Loading client…</div>
    );
  }
  if (error || !client) {
    return <div className="p-10 text-sm text-destructive">Client not found.</div>;
  }

  return (
    <div>
      <ClientHeader client={client} />

      <div className="px-6 lg:px-10 py-6">
        <Tabs
          value={tab}
          onValueChange={(v) => setSearchParams({ tab: v })}
          className="space-y-5"
        >
          <TabsList className="bg-secondary/40 p-1">
            <TabsTrigger value="overview" className="text-sm">
              Overview
            </TabsTrigger>
            <TabsTrigger value="preferences" className="text-sm">
              Preferences
            </TabsTrigger>
            <TabsTrigger value="cv" className="text-sm">
              CV studio
            </TabsTrigger>
            <TabsTrigger value="jobs" className="text-sm">
              Jobs
            </TabsTrigger>
            <TabsTrigger value="outreach" className="text-sm">
              Outreach
            </TabsTrigger>
            <TabsTrigger value="linkedin" className="text-sm">
              LinkedIn
            </TabsTrigger>
            <TabsTrigger value="reports" className="text-sm">
              Reports
            </TabsTrigger>
            <TabsTrigger value="search_studio" className="text-sm">
              Search Studio
            </TabsTrigger>
            <TabsTrigger value="csv_jobs" className="text-sm gap-1.5">
              <FileSpreadsheet className="h-3 w-3" />
              CSV Jobs
            </TabsTrigger>
            <TabsTrigger value="applied" className="text-sm gap-1.5">
              <CheckCircle2 className="h-3 w-3" />
              Applied
            </TabsTrigger>
            <TabsTrigger value="onboarding" className="text-sm">
              Onboarding
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-0">
            <ActivityPanel clientId={client.id} />
          </TabsContent>

          <TabsContent value="preferences" className="mt-0">
            <PreferencesPanel client={client} />
          </TabsContent>

          <TabsContent value="cv" className="mt-0">
            <CvPanel client={client} />
          </TabsContent>

          <TabsContent value="jobs" className="mt-0">
            <JobsPanel client={client} />
          </TabsContent>

          <TabsContent value="outreach" className="mt-0">
            <OutreachPanel client={client} />
          </TabsContent>

          <TabsContent value="linkedin" className="mt-0">
            <LinkedInPanel client={client} />
          </TabsContent>

          <TabsContent value="reports" className="mt-0">
            <WeeklyReportsPanel client={client} />
          </TabsContent>

          <TabsContent value="search_studio" className="mt-0">
            <JobSearchStudioPanel clientId={client.id} client={client} />
          </TabsContent>

          <TabsContent value="csv_jobs" className="mt-0">
            <CsvJobsPanel client={client} />
          </TabsContent>

          <TabsContent value="applied" className="mt-0">
            <AppliedJobsPanel client={client} />
          </TabsContent>

          <TabsContent value="onboarding" className="mt-0">
            <OnboardingPanel client={client} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
