import { useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useClients } from "@/hooks/useClients";
import { LinkedInPanel } from "@/components/clients/LinkedInPanel";
import { useClient } from "@/hooks/useClients";
import { Linkedin } from "lucide-react";

export default function LinkedinTool() {
  const [clientId, setClientId] = useState<string>("");
  const { data: clients } = useClients();
  const { data: client } = useClient(clientId || undefined);

  return (
    <div>
      <PageHeader
        eyebrow="AI tools"
        title="LinkedIn rebuild studio"
        subtitle="One paste, one click - full headline, About, experience rewrite + score."
      />
      <div className="px-6 lg:px-10 py-6 space-y-5">
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <Linkedin className="h-5 w-5 text-primary shrink-0" />
            <div className="flex-1">
              <div className="text-sm font-medium">Choose a client</div>
              <div className="text-xs text-muted-foreground">
                Audits use the client's target roles + industries from preferences.
              </div>
            </div>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger className="w-[280px]">
                <SelectValue placeholder="Select a client…" />
              </SelectTrigger>
              <SelectContent>
                {(clients ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.fullName} {c.currentRole ? `· ${c.currentRole}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </Card>

        {client ? (
          <>
            <div className="text-xs text-muted-foreground">
              <Link to={`/clients/${client.id}`} className="hover:text-foreground transition-colors">
                Open full client profile →
              </Link>
            </div>
            <LinkedInPanel client={client} />
          </>
        ) : (
          <Card className="p-12 text-center">
            <Linkedin className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <div className="font-display text-2xl mb-1">Pick a client to begin</div>
            <p className="text-sm text-muted-foreground">
              The audit pulls target preferences + experience automatically.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
