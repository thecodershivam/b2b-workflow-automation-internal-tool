import { useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useClients, useClient } from "@/hooks/useClients";
import { CvPanel } from "@/components/clients/CvPanel";
import { FileText } from "lucide-react";

export default function CvTool() {
  const [clientId, setClientId] = useState<string>("");
  const { data: clients } = useClients();
  const { data: client } = useClient(clientId || undefined);

  return (
    <div>
      <PageHeader
        eyebrow="AI tools"
        title="CV studio"
        subtitle="Upload, parse and generate 4 ATS-optimized CV variants per client."
      />
      <div className="px-6 lg:px-10 py-6 space-y-5">
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <FileText className="h-5 w-5 text-primary shrink-0" />
            <div className="flex-1">
              <div className="text-sm font-medium">Pick a client</div>
              <div className="text-xs text-muted-foreground">
                Variants are tailored to the client's target roles in preferences.
              </div>
            </div>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger className="w-[280px]">
                <SelectValue placeholder="Select a client…" />
              </SelectTrigger>
              <SelectContent>
                {(clients ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.fullName}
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
            <CvPanel client={client} />
          </>
        ) : (
          <Card className="p-12 text-center">
            <FileText className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <div className="font-display text-2xl mb-1">Pick a client to begin</div>
            <p className="text-sm text-muted-foreground">
              Upload the original CV, then generate 4 ATS-optimized variants.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
