import * as React from "react";
import Link from "next/link";
import { Layers, ShieldCheck, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/card";
import { LoginForm } from "./login-form";

// searchParams is a dynamic prop — opt out of static shell validation.
export const instant = false;

interface LoginPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const resolvedParams = await searchParams;
  let initialError: string | undefined;

  if (resolvedParams.error === "unauthorized") {
    initialError =
      "Your session does not have administrator privileges in organization_members. Access restricted.";
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-radial from-muted/40 via-background to-background">
      <div className="w-full max-w-md flex flex-col gap-6">
        {/* Top Brand Header */}
        <div className="flex flex-col items-center text-center gap-2">
          <div className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md ring-1 ring-primary/20">
            <Layers className="size-6" />
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-xl font-bold tracking-tight text-foreground">
              CogniFlow
            </span>
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-mono text-muted-foreground">
              MVP v0.1
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground max-w-xs">
            Agency-grade Influencer CRM & AI Outreach Platform
          </p>
        </div>

        {/* Login Card */}
        <Card className="border-border/80 bg-card shadow-lg">
          <CardHeader className="p-6 pb-4 border-b border-border/50 flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-foreground">
                Administrator Sign In
              </span>
              <Badge
                variant="outline"
                className="text-[10px] border-primary/20 bg-primary/5 text-primary flex items-center gap-1"
              >
                <ShieldCheck className="size-3" />
                Sole Admin Access
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Enter your credentials to manage LA GLAMOR, Nukh, and Rinks workspaces.
            </p>
          </CardHeader>

          <CardContent className="p-6">
            <LoginForm initialError={initialError} />
          </CardContent>

          <CardFooter className="p-4 px-6 border-t border-border/50 bg-muted/20 flex flex-col gap-2 rounded-b-xl text-center">
            <p className="text-[11px] text-muted-foreground">
              Public self-registration is disabled. Access is reserved exclusively for the provisioned agency administrator.
            </p>
            <div className="pt-1">
              <Link
                href="/showcase"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline transition-colors"
              >
                <span>Viewing project progress as a teammate? Open Public Showcase</span>
                <ArrowRight className="size-3" />
              </Link>
            </div>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
