import { useState } from "react";
import { Link } from "react-router-dom";
import { useClients, useUsers } from "@/hooks/useClients";
import { useSession } from "@/lib/auth-client";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AddClientDialog } from "@/components/clients/AddClientDialog";
import { ShareOnboardingDialog } from "@/components/clients/ShareOnboardingDialog";
import { Search, ArrowUpRight, Sparkles } from "lucide-react";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group";

const statusOptions = [
  { value: "", label: "All" },
  { value: "onboarding", label: "Onboarding" },
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "completed", label: "Completed" },
];

export default function Clients() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as Record<string, unknown> | undefined)?.role === "admin";
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [tierFilter, setTierFilter] = useState<"" | "standard" | "premium">("");
  const [scope, setScope] = useState<"mine" | "all">("all");
  const { data: allClients, isPending } = useClients({
    search: search || undefined,
    status: status || undefined,
    csmId: isAdmin && scope === "all" ? undefined : session?.user.id,
  });
  const clients = tierFilter
    ? (allClients ?? []).filter((c) => (c.tier ?? "standard") === tierFilter)
    : allClients;
  const { data: users } = useUsers();

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Clients"
        subtitle="Onboard, assign and manage every client across the 30-Day Interview Sprint program."
        actions={
          <div className="flex items-center gap-2">
            <ShareOnboardingDialog />
            <AddClientDialog />
          </div>
        }
      />

      <div className="px-6 lg:px-10 py-6 space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, email, company…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-10"
            />
          </div>

          {isAdmin ? (
            <ToggleGroup
              type="single"
              value={scope}
              onValueChange={(v) => v && setScope(v as "mine" | "all")}
              className="bg-secondary/50 rounded-lg p-1"
            >
              <ToggleGroupItem value="mine" className="text-xs h-8 px-3 rounded-md">
                My clients
              </ToggleGroupItem>
              <ToggleGroupItem value="all" className="text-xs h-8 px-3 rounded-md">
                All clients
              </ToggleGroupItem>
            </ToggleGroup>
          ) : null}

          <ToggleGroup
            type="single"
            value={status}
            onValueChange={(v) => setStatus(v ?? "")}
            className="bg-secondary/50 rounded-lg p-1"
          >
            {statusOptions.map((s) => (
              <ToggleGroupItem
                key={s.value}
                value={s.value}
                className="text-xs h-8 px-3 rounded-md"
              >
                {s.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <ToggleGroup
            type="single"
            value={tierFilter}
            onValueChange={(v) => setTierFilter((v ?? "") as "" | "standard" | "premium")}
            className="bg-secondary/50 rounded-lg p-1"
          >
            <ToggleGroupItem value="" className="text-xs h-8 px-3 rounded-md">
              All tiers
            </ToggleGroupItem>
            <ToggleGroupItem value="standard" className="text-xs h-8 px-3 rounded-md">
              Standard
            </ToggleGroupItem>
            <ToggleGroupItem value="premium" className="text-xs h-8 px-3 rounded-md">
              <Sparkles className="h-3 w-3 mr-1 text-amber-600" />
              Premium
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <Card className="overflow-hidden">
          <table className="w-full">
            <thead className="bg-secondary/30 border-b border-border">
              <tr className="text-left text-[10px] uppercase tracking-widest text-muted-foreground">
                <th className="px-5 py-3 font-medium">Client</th>
                <th className="px-5 py-3 font-medium hidden md:table-cell">Role</th>
                <th className="px-5 py-3 font-medium hidden xl:table-cell">Tier</th>
                <th className="px-5 py-3 font-medium hidden lg:table-cell">CSM</th>
                <th className="px-5 py-3 font-medium text-center">Jobs</th>
                <th className="px-5 py-3 font-medium text-center">Outreach</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(clients ?? []).map((c) => (
                <tr
                  key={c.id}
                  className="hover:bg-secondary/30 transition-colors cursor-pointer"
                >
                  <td className="px-5 py-3">
                    <Link to={`/clients/${c.id}`} className="block">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-full bg-primary/15 text-primary flex items-center justify-center text-sm font-semibold shrink-0">
                          {c.fullName.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{c.fullName}</div>
                          <div className="text-xs text-muted-foreground truncate">
                            {c.email}
                          </div>
                        </div>
                      </div>
                    </Link>
                  </td>
                  <td className="px-5 py-3 hidden md:table-cell">
                    <div className="text-sm truncate max-w-[200px]">
                      {c.currentRole ?? "-"}
                    </div>
                    <div className="text-xs text-muted-foreground truncate max-w-[200px]">
                      {c.currentCompany ?? "-"}
                    </div>
                  </td>
                  <td className="px-5 py-3 hidden xl:table-cell">
                    {c.tier === "premium" ? (
                      <Badge className="bg-gradient-to-r from-amber-500 to-amber-600 text-white border-0 text-[10px]">
                        <Sparkles className="h-3 w-3 mr-1" />
                        Premium
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-5 py-3 hidden lg:table-cell">
                    {c.assignedCsm ? (
                      <div className="flex items-center gap-2">
                        <div className="h-6 w-6 rounded-full bg-accent/15 text-accent flex items-center justify-center text-[10px] font-semibold">
                          {c.assignedCsm.name.slice(0, 1).toUpperCase()}
                        </div>
                        <span className="text-sm">{c.assignedCsm.name}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">Unassigned</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-center text-sm font-mono">{c.jobsCount}</td>
                  <td className="px-5 py-3 text-center text-sm font-mono">
                    {c.outreachCount}
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="px-5 py-3">
                    <Link to={`/clients/${c.id}`}>
                      <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
                    </Link>
                  </td>
                </tr>
              ))}
              {!isPending && (clients?.length ?? 0) === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-16 text-center">
                    <div className="font-display text-2xl mb-2">No clients yet</div>
                    <p className="text-sm text-muted-foreground mb-5">
                      Onboard your first client to start the 30-Day Interview Sprint.
                    </p>
                    <AddClientDialog />
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </Card>

        {users && users.length > 0 ? (
          <div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-3">
              CSM team workload
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {users.map((u) => (
                <Card key={u.id} className="p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="h-9 w-9 rounded-full bg-accent/15 text-accent flex items-center justify-center font-semibold">
                      {u.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{u.name}</div>
                      <div className="text-xs text-muted-foreground truncate">{u.email}</div>
                    </div>
                  </div>
                  <div className="flex items-end justify-between">
                    <div>
                      <div className="font-display text-3xl">{u.clientCount}</div>
                      <div className="text-xs text-muted-foreground">clients assigned</div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    active: "bg-primary/15 text-primary border-primary/30",
    onboarding: "bg-info/15 text-foreground border-border",
    paused: "bg-warning/15 border-border text-foreground",
    completed: "bg-secondary text-muted-foreground border-border",
  };
  return (
    <Badge variant="outline" className={`${map[status] ?? "border-border"} text-[10px]`}>
      {status}
    </Badge>
  );
}
