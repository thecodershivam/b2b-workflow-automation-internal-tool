import { NavLink } from "react-router-dom";
import { useSession, signOut } from "@/lib/auth-client";
import {
  LayoutDashboard,
  Users,
  Inbox,
  Briefcase,
  LogOut,
  FileText,
  Linkedin,
  Shield,
  Mail,
  Zap,
  MessageSquare,
  UserPlus,
  CalendarClock,
  ListChecks,
  BarChart3,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useNavigate } from "react-router-dom";
import { useReplyCount } from "@/hooks/useReplies";
import { useLinkedinTaskCount } from "@/hooks/useLinkedinTasks";

const navItems = [
  { to: "/", icon: LayoutDashboard, label: "Overview" },
  { to: "/clients", icon: Users, label: "Clients" },
  { to: "/queue", icon: Inbox, label: "Daily queue" },
  { to: "/daily-ops", icon: Zap, label: "Daily ops" },
  { to: "/replies", icon: MessageSquare, label: "Replies" },
  { to: "/linkedin-queue", icon: UserPlus, label: "LinkedIn tasks" },
  { to: "/campaigns", icon: CalendarClock, label: "Campaigns" },
  { to: "/sop", icon: ListChecks, label: "Daily SOP" },
  { to: "/jobs", icon: Briefcase, label: "Jobs" },
  { to: "/templates", icon: Mail, label: "Templates" },
];

const toolItems = [
  { to: "/tools/cv", icon: FileText, label: "CV studio" },
  { to: "/tools/linkedin", icon: Linkedin, label: "LinkedIn rebuild" },
];

export function Sidebar() {
  const { data } = useSession();
  const navigate = useNavigate();
  const { data: replyCount } = useReplyCount();
  const { data: linkedinTaskCount } = useLinkedinTaskCount();

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  return (
    <aside className="hidden md:flex w-64 flex-col bg-sidebar border-r border-sidebar-border h-screen sticky top-0">
      <div className="px-5 py-5 border-b border-sidebar-border">
        <div className="flex items-center gap-2">
          <img src="/logo.svg" alt="RecruitOps" className="h-8 w-8 rounded-lg" />
          <div>
            <div className="font-display text-lg leading-none">RecruitOps</div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1">
              CSM Console
            </div>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <div className="px-3 mb-2 text-[10px] uppercase tracking-widest text-muted-foreground font-medium">
            Workspace
          </div>
          <div className="space-y-0.5">
            {navItems.map((item) => (
              <NavItem
                key={item.to}
                {...item}
                badge={
                  item.to === "/replies"
                    ? replyCount
                    : item.to === "/linkedin-queue"
                      ? linkedinTaskCount
                      : undefined
                }
              />
            ))}
          </div>
        </div>

        <div>
          <div className="px-3 mb-2 text-[10px] uppercase tracking-widest text-muted-foreground font-medium">
            AI tools
          </div>
          <div className="space-y-0.5">
            {toolItems.map((item) => (
              <NavItem key={item.to} {...item} />
            ))}
          </div>
        </div>

        {data?.user && (data.user as Record<string, unknown>).role === "admin" ? (
          <div>
            <div className="px-3 mb-2 text-[10px] uppercase tracking-widest text-muted-foreground font-medium">
              Admin
            </div>
            <div className="space-y-0.5">
              <NavItem to="/team" icon={Shield} label="Team" />
              <NavItem to="/team-metrics" icon={BarChart3} label="Team metrics" />
            </div>
          </div>
        ) : null}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-3 px-2 py-2 rounded-lg">
          <div className="h-8 w-8 rounded-full bg-primary/15 text-primary flex items-center justify-center text-sm font-semibold">
            {(data?.user.name ?? data?.user.email ?? "?").slice(0, 1).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate">{data?.user.name ?? "-"}</div>
            <div className="text-xs text-muted-foreground truncate">{data?.user.email}</div>
          </div>
          <button
            onClick={handleSignOut}
            className="text-muted-foreground hover:text-foreground transition-colors p-1"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

function NavItem({
  to,
  icon: Icon,
  label,
  badge,
}: {
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  badge?: number;
}) {
  return (
    <NavLink
      to={to}
      end={to === "/"}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors",
          isActive
            ? "bg-sidebar-accent text-foreground font-medium"
            : "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent/50"
        )
      }
    >
      <Icon className="h-4 w-4" />
      <span>{label}</span>
      {badge && badge > 0 ? (
        <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[11px] font-semibold flex items-center justify-center">
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </NavLink>
  );
}
