import { SuspenseLoadingBridge } from "@/components/ui/global-loading-provider";

export default function DashboardRouteLoading() {
  return <SuspenseLoadingBridge variant="admin" />;
}
