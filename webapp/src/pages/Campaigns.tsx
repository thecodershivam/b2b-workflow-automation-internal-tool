import { useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CalendarClock, Loader2 } from "lucide-react";
import { useCampaigns } from "@/hooks/useCampaigns";
import { ScheduleCampaignDialog } from "@/components/campaigns/ScheduleCampaignDialog";
import { CampaignCard } from "@/components/campaigns/CampaignCard";

export default function Campaigns() {
  const { data, isLoading } = useCampaigns();
  const campaigns = data ?? [];
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <div>
      <PageHeader
        eyebrow="Automation"
        title="Campaigns"
        subtitle="Schedule outreach sends to fire automatically at a future time — one email at a time so clients' inboxes stay safe."
        actions={
          <Button size="lg" onClick={() => setDialogOpen(true)}>
            <CalendarClock className="h-4 w-4 mr-2" />
            Schedule a send
          </Button>
        }
      />

      <div className="px-6 lg:px-10 py-6 space-y-5">
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-10 justify-center">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading campaigns…
          </div>
        ) : campaigns.length === 0 ? (
          <Card className="p-12 text-center">
            <CalendarClock className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <div className="font-display text-3xl mb-2">Nothing scheduled.</div>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Queue some outreach, then schedule a send to fire it off
              automatically — even while you're away.
            </p>
            <Button className="mt-5" onClick={() => setDialogOpen(true)}>
              <CalendarClock className="h-4 w-4 mr-2" />
              Schedule a send
            </Button>
          </Card>
        ) : (
          campaigns.map((campaign) => (
            <CampaignCard key={campaign.id} campaign={campaign} />
          ))
        )}
      </div>

      <ScheduleCampaignDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  );
}
