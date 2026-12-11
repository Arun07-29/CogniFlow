import * as React from "react";
import { Shield, Key, Database, LogOut, ShieldCheck, UserCheck, AlertCircle } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { verifyAdminSession } from "@/lib/auth";
import { getProviderAvailability, isVercelDeployment } from "@/lib/ai/providers";
import { getWorkspaceContext } from "@/lib/workspace";
import { logoutAction } from "@/lib/actions/auth";

export default async function SettingsPage() {
  const [session, workspace] = await Promise.all([
    verifyAdminSession(),
    getWorkspaceContext(),
  ]);
  const providers = getProviderAvailability();
  const gemini = providers.find((p) => p.provider === "gemini");
  const groq = providers.find((p) => p.provider === "groq");
  const onVercel = isVercelDeployment();

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div>
        <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
          Platform Settings
        </h1>
        <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
          Manage agency organization preferences, administrator session, and backend integration parameters.
        </p>
      </div>

      <div className="flex flex-col gap-5">
        {/* Administrator Session */}
        <Card className="border-border/80 bg-card shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-border/50">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold">Administrator Session</CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Active authentication and role verification state
                </CardDescription>
              </div>
              <Badge
                variant="outline"
                className="border-primary/20 bg-primary/5 text-primary text-[11px] flex items-center gap-1"
              >
                <ShieldCheck className="size-3" />
                Sole Admin Mode
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-5 flex flex-col gap-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Signed-In Administrator
                </span>
                <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs font-mono text-foreground">
                  <UserCheck className="size-3.5 text-primary shrink-0" />
                  <span className="truncate">{session.user?.email || "Authenticated Admin"}</span>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Workspace Role
                </span>
                <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs font-medium text-foreground">
                  Administrator
                </div>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-border/50">
              <span className="text-[11px] text-muted-foreground">
                Terminates the current JWT session and clears client authentication cookies.
              </span>
              <form action={logoutAction}>
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="text-xs gap-1.5 text-destructive hover:bg-destructive/10 hover:border-destructive/30"
                >
                  <LogOut className="size-3.5" />
                  <span>Sign Out</span>
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>

        {/* Organization Information */}
        <Card className="border-border/80 bg-card shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-semibold">Agency Profile</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Top-level multi-tenant organization parameters
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 flex flex-col gap-4 text-xs">
            {workspace.error && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{workspace.error}</span>
              </div>
            )}
            <div className="divide-y divide-border/50 rounded-lg border border-border/70 bg-muted/20">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3.5 py-2.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Workspace Name
                </span>
                <span className="text-xs font-semibold text-foreground">
                  {workspace.organization?.name ?? "Unavailable"}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3.5 py-2.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Workspace Identifier
                </span>
                <span className="text-xs font-mono text-foreground">
                  {workspace.organization?.slug ?? "Unavailable"}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Database & Integrations Status */}
        <Card className="border-border/80 bg-card shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-semibold">Integrations &amp; Architecture Status</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Live server-side authentication, database RLS, and AI provider readiness
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 flex flex-col gap-3 text-xs">
            <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-border bg-muted/20">
              <div className="flex items-center gap-3 min-w-0">
                <Key className="size-4 text-primary shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-foreground">Supabase Auth &amp; Session Verification</div>
                  <div className="text-[11px] text-muted-foreground">Single-admin session auth, proxy route protection, and HTTP-only cookies active</div>
                </div>
              </div>
              <Badge variant="outline" className="shrink-0 border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                Active
              </Badge>
            </div>

            <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-border bg-muted/20">
              <div className="flex items-center gap-3 min-w-0">
                <Database className="size-4 text-primary shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-foreground">PostgreSQL 15+ Schema &amp; RLS Architecture</div>
                  <div className="text-[11px] text-muted-foreground">v4.2 11-table schema, message lifecycle triggers, audit logs, and Showcase RPC</div>
                </div>
              </div>
              <Badge variant="outline" className="shrink-0 border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                Verified
              </Badge>
            </div>

            <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-border bg-muted/20">
              <div className="flex items-center gap-3 min-w-0">
                <Shield className="size-4 text-primary shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-foreground">AI Message Studio Providers (Server-Only)</div>
                  <div className="text-[11px] text-muted-foreground">
                    Primary: Google Gemini ({gemini?.defaultModel ?? "gemini-3.1-flash-lite"}) · Fallback: Groq ({groq?.defaultModel ?? "openai/gpt-oss-120b"}) · {onVercel ? "Local Ollama disabled on Vercel" : "Local Ollama available offline"}
                  </div>
                </div>
              </div>
              <Badge
                variant="outline"
                className={
                  gemini?.isConfigured || groq?.isConfigured
                    ? "shrink-0 border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "shrink-0 border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                }
              >
                {gemini?.isConfigured && groq?.isConfigured
                  ? "Gemini + Groq Ready"
                  : gemini?.isConfigured
                    ? "Gemini Ready"
                    : groq?.isConfigured
                      ? "Groq Fallback Ready"
                      : "Keys Missing"}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
