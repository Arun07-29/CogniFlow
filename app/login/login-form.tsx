"use client";

import * as React from "react";
import { useActionState } from "react";
import { loginAction, type AuthActionResult } from "@/lib/actions/auth";
import { useLoadingOperation } from "@/components/ui/global-loading-provider";
import { Button } from "@/components/ui/button";
import { Lock, Mail, Loader2, AlertCircle, ShieldAlert } from "lucide-react";

interface LoginFormProps {
  initialError?: string;
}

export function LoginForm({ initialError }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState<AuthActionResult | null, FormData>(
    loginAction,
    null
  );

  useLoadingOperation("auth-login", isPending);

  const displayError = state?.error || initialError;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {displayError && (
        <div className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          {displayError.includes("Access denied") ? (
            <ShieldAlert className="size-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
          )}
          <span className="leading-relaxed">{displayError}</span>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="email"
          className="text-xs font-semibold text-foreground tracking-tight"
        >
          Administrator Email
        </label>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            autoFocus
            placeholder="admin@cogniflow.app"
            disabled={isPending}
            className="w-full rounded-lg border border-border/80 bg-background/60 py-2 pl-9 pr-3 text-xs md:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary disabled:opacity-50 transition-colors"
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="password"
          className="text-xs font-semibold text-foreground tracking-tight"
        >
          Password
        </label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            placeholder="••••••••••••"
            disabled={isPending}
            className="w-full rounded-lg border border-border/80 bg-background/60 py-2 pl-9 pr-3 text-xs md:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary disabled:opacity-50 transition-colors"
          />
        </div>
      </div>

      <Button
        type="submit"
        disabled={isPending}
        className="mt-2 w-full h-9 text-xs md:text-sm font-semibold shadow-xs"
      >
        {isPending ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            <span>Verifying Credentials...</span>
          </>
        ) : (
          <span>Sign In as Administrator</span>
        )}
      </Button>
    </form>
  );
}
