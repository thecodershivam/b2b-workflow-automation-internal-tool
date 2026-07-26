import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight } from "lucide-react";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const result = await authClient.signIn.email({
      email: email.trim(),
      password,
    });
    setLoading(false);
    if (result.error) {
      setError(result.error.message || "Invalid credentials");
      return;
    }
    navigate("/");
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="mb-12 flex items-center gap-2">
            <img src="/logo.svg" alt="RecruitOps" className="h-9 w-9 rounded-lg" />
            <span className="font-display text-2xl tracking-tight">RecruitOps</span>
          </div>

          <h1 className="font-display text-5xl md:text-6xl leading-[0.95] mb-3">
            Sign in to <em>your</em> console
          </h1>
          <p className="text-muted-foreground mb-10 text-balance">
            Your daily mission control for client outreach, CV craft, and pipeline mastery.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-xs uppercase tracking-wider text-muted-foreground">
                Work email
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-12 text-base"
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-xs uppercase tracking-wider text-muted-foreground">
                Password
              </Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="h-12 text-base"
              />
            </div>

            {error ? (
              <p className="text-sm text-destructive">{error}</p>
            ) : null}

            <Button
              type="submit"
              disabled={loading || !email || !password}
              className="w-full h-12 font-semibold group"
            >
              {loading ? "Signing in..." : "Sign in"}
              <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Button>
          </form>

          <p className="mt-8 text-xs text-muted-foreground">
            Credentials provided by your admin. Contact your team lead if you need access.
          </p>
        </div>
      </div>

      <div className="hidden lg:block relative overflow-hidden bg-secondary/30 border-l border-border">
        <div className="absolute inset-0 grid-bg opacity-50" />
        <div className="absolute inset-0 bg-gradient-to-tr from-background via-transparent to-primary/5" />
        <div className="relative z-10 h-full p-12 flex flex-col justify-between">
          <div className="space-y-1 max-w-md">
            <div className="chip mb-4">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-glow-pulse" />
              <span>Live operations</span>
            </div>
            <h2 className="font-display text-4xl leading-tight">
              60 clients. 1,200 outreaches a week. <em>One console.</em>
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <StatCard label="Daily outreach" value="18.4" suffix="avg / client" />
            <StatCard label="Reply rate" value="22%" suffix="last 7 days" />
            <StatCard label="Jobs matched" value="847" suffix="this month" />
            <StatCard label="Interviews" value="34" suffix="last 30 days" />
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, suffix }: { label: string; value: string; suffix: string }) {
  return (
    <div className="rounded-xl border border-border bg-card/50 backdrop-blur p-4">
      <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">{label}</div>
      <div className="font-display text-3xl text-foreground">{value}</div>
      <div className="text-xs text-muted-foreground mt-0.5">{suffix}</div>
    </div>
  );
}
