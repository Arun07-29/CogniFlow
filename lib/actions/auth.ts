"use server";

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export interface AuthActionResult {
  success?: boolean;
  error?: string;
}

/**
 * Server action to authenticate an administrator via email and password.
 * Enforces strictly that the authenticated user possesses the 'admin' role
 * in organization_members before allowing access.
 */
export async function loginAction(
  prevState: AuthActionResult | null,
  formData: FormData
): Promise<AuthActionResult> {
  const email = formData.get("email")?.toString().trim();
  const password = formData.get("password")?.toString();

  if (!email || !password) {
    return { error: "Please enter both email and password." };
  }

  let shouldRedirect = false;

  try {
    const supabase = await createClient();

    // 1. Authenticate with Supabase Auth
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError || !data.user) {
      return { error: signInError?.message || "Invalid credentials. Please verify your email and password." };
    }

    // 2. Strict Role Verification: must have 'admin' role in organization_members
    const { data: member, error: memberError } = await supabase
      .from("organization_members")
      .select("organization_id, role")
      .eq("user_id", data.user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (memberError || !member || member.role !== "admin") {
      // Immediately sign out unauthorized users
      await supabase.auth.signOut();
      return {
        error:
          "Access denied. This account has not been provisioned as an agency administrator in organization_members.",
      };
    }

    shouldRedirect = true;
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "An unexpected error occurred during authentication.",
    };
  }

  if (shouldRedirect) {
    redirect("/dashboard");
  }

  return { success: true };
}

/**
 * Server action to sign out the current administrator session and redirect to /login.
 */
export async function logoutAction(): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Ignore errors on signout to guarantee redirect to login
  }
  redirect("/login");
}
