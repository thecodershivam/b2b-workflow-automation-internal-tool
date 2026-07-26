import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useUsers, useUpdateClient } from "@/hooks/useClients";
import type { Client } from "@/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowLeft, ExternalLink, Mail, Phone, Linkedin, MapPin, Copy, Sparkles } from "lucide-react";
import { toast } from "sonner";

export function ClientHeader({ client }: { client: Client }) {
  const { data: users } = useUsers();
  const update = useUpdateClient();

  const handleAssign = async (csmId: string) => {
    await update.mutateAsync({ id: client.id, assignedCsmId: csmId });
    toast.success("Client reassigned");
  };

  const handleStatus = async (status: string) => {
    await update.mutateAsync({ id: client.id, status });
    toast.success(`Status set to ${status}`);
  };

  const copyShareLink = () => {
    const url = `${window.location.origin}/share/${client.publicSlug}`;
    navigator.clipboard.writeText(url);
    toast.success("Client dashboard link copied");
  };

  return (
    <div className="border-b border-border bg-background sticky top-0 z-10">
      <div className="px-6 lg:px-10 pt-5 pb-6">
        <Link
          to="/clients"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-4"
        >
          <ArrowLeft className="h-3 w-3" />
          All clients
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 rounded-xl bg-primary/15 text-primary flex items-center justify-center text-2xl font-semibold shrink-0">
              {client.fullName.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="font-display text-4xl leading-none">{client.fullName}</h1>
                {client.tier === "premium" ? (
                  <Badge className="bg-gradient-to-r from-amber-500 to-amber-600 text-white border-0 text-[10px] uppercase tracking-widest shadow-sm">
                    <Sparkles className="h-3 w-3 mr-1" />
                    Premium
                  </Badge>
                ) : null}
              </div>
              <div className="text-sm text-muted-foreground mt-2">
                {client.currentRole ?? "Role unknown"}
                {client.currentCompany ? ` · ${client.currentCompany}` : ""}
                {client.yearsExperience ? ` · ${client.yearsExperience} yrs` : ""}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 text-xs text-muted-foreground">
                {client.email ? (
                  <a
                    href={`mailto:${client.email}`}
                    className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
                  >
                    <Mail className="h-3 w-3" />
                    {client.email}
                  </a>
                ) : null}
                {client.phone ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3 w-3" />
                    {client.phone}
                  </span>
                ) : null}
                {client.location ? (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3 w-3" />
                    {client.location}
                  </span>
                ) : null}
                {client.linkedinUrl ? (
                  <a
                    href={
                      client.linkedinUrl.startsWith("http")
                        ? client.linkedinUrl
                        : `https://${client.linkedinUrl}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
                  >
                    <Linkedin className="h-3 w-3" />
                    LinkedIn
                  </a>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Status
              </span>
              <Select value={client.status} onValueChange={handleStatus}>
                <SelectTrigger className="h-8 w-[130px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="onboarding">Onboarding</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="paused">Paused</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
                CSM
              </span>
              <Select
                value={client.assignedCsmId ?? ""}
                onValueChange={handleAssign}
              >
                <SelectTrigger className="h-8 w-[160px] text-xs">
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  {(users ?? []).map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button variant="outline" size="sm" onClick={copyShareLink}>
              <Copy className="h-3.5 w-3.5 mr-1.5" />
              Share link
            </Button>

            <Button variant="outline" size="sm" asChild>
              <Link to={`/share/${client.publicSlug}`} target="_blank">
                <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                Open public
              </Link>
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mt-4">
          <Badge variant="outline" className="border-border bg-secondary/40 text-xs">
            <span className="text-muted-foreground mr-1">Package:</span>
            {client.packageType ?? "30-day-sprint"}
          </Badge>
          {client.gmailEmail ? (
            <Badge variant="outline" className="border-border bg-secondary/40 text-xs">
              <Mail className="h-3 w-3 mr-1" />
              Outreach via {client.gmailEmail}
            </Badge>
          ) : null}
        </div>
      </div>
    </div>
  );
}
