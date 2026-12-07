import { cache } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export interface AdminSession {
  isAuthenticated: boolean;
  isAdmin: boolean;
  user: {
    id: string;
    email?: string;
  } | null;
  organizationId: string | null;
  error?: string;
}

/**
 * Server-side verification of administrator authentication and organization membership.
 * Uses React cache() to deduplicate queries within a single render pass.
 *
 * Verifies:
 * 1. A valid Supabase Auth session exists.
 * 2. The authenticated user possesses role = 'admin' in organization_members.
 */
export const verifyAdminSession = cache(async (): Promise<AdminSession> => {
  // Defer to request time before Supabase auth.getUser() executes GoTrueClient's
  // Date.now() token-expiry check during Next.js 16 runtime prerendering.
  // Must stay outside try/catch so Next.js prerender bailout is not swallowed.
  await connection();

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        isAuthenticated: false,
        isAdmin: false,
        user: null,
        organizationId: null,
        error: authError?.message || "Not authenticated",
      };
    }

    // Verify role in organization_members
    const { data: member, error: memberError } = await supabase
      .from("organization_members")
      .select("organization_id, role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (memberError) {
      return {
        isAuthenticated: true,
        isAdmin: false,
        user: { id: user.id, email: user.email },
        organizationId: null,
        error: memberError.message,
      };
    }

    if (!member || member.role !== "admin") {
      return {
        isAuthenticated: true,
        isAdmin: false,
        user: { id: user.id, email: user.email },
        organizationId: null,
        error: "User does not have administrator privileges in organization_members",
      };
    }

    return {
      isAuthenticated: true,
      isAdmin: true,
      user: { id: user.id, email: user.email },
      organizationId: member.organization_id,
    };
  } catch (err) {
    return {
      isAuthenticated: false,
      isAdmin: false,
      user: null,
      organizationId: null,
      error: err instanceof Error ? err.message : "Session verification failed",
    };
  }
});
