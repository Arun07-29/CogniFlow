import * as React from "react";
import Link from "next/link";
import { LockKeyhole, ArrowRight } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { LoginForm } from "./login-form";
import { BrandLogo } from "@/components/layout/brand-logo";

// searchParams is a dynamic prop — opt out of static shell validation.
export const instant = false;

interface LoginPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const resolvedParams = await searchParams;
  let initialError: string | undefined;

  if (
    resolvedParams.error === "unauthorized" ||
    resolvedParams.error === "unauthorized_admin"
  ) {
    initialError =
      "Access denied: Your account is not provisioned as an authorized organization administrator.";
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4 md:p-6">
      {/* Top Brand Header */}
      <div className="mb-8 flex flex-col items-center gap-2 text-center">
        <BrandLogo size="lg" />
        <p className="text-xs text-muted-foreground">
          Influencer CRM &amp; Instagram Outreach Platform
        </p>
      </div>

      {/* Main Login Card */}
      <Card className="w-full max-w-md border-border bg-card shadow-lg">
        <CardHeader className="space-y-1.5 border-b border-border/70 p-6 pb-5">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg font-bold tracking-tight flex items-center gap-2">
              <LockKeyhole className="size-4.5 text-foreground" />
              Administrator Sign In
            </CardTitle>
            <span className="text-[11px] font-semibold bg-primary text-primary-foreground px-2.5 py-0.5 rounded-full">
              Sole Admin Access
            </span>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            Sign in to access CogniFlow workspaces, creator rosters, and Instagram outreach workflows.
          </CardDescription>
        </CardHeader>

        <CardContent className="p-6">
          <LoginForm initialError={initialError} />
        </CardContent>

        <CardFooter className="p-4 px-6 border-t border-border/60 bg-muted/20 flex flex-col gap-2 rounded-b-xl text-center">
          <p className="text-[11px] text-muted-foreground">
            Public self-registration is disabled. Access is reserved exclusively for the provisioned agency administrator.
          </p>
          <div className="pt-1">
            <Link
              href="/showcase"
              className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:underline transition-colors"
            >
              <span>Viewing project progress as a teammate? Open Showcase</span>
              <ArrowRight className="size-3" />
            </Link>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
