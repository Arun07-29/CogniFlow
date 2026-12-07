import { redirect } from "next/navigation";
import { verifyAdminSession } from "@/lib/auth";

// Root redirect accesses cookies() — opt out of static shell validation.
export const instant = false;

export default async function RootPage() {
  const session = await verifyAdminSession();

  if (session.isAuthenticated && session.isAdmin) {
    redirect("/dashboard");
  }

  redirect("/login");
}
