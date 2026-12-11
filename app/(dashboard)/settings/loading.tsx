import { SuspenseLoadingBridge } from "@/components/ui/global-loading-provider";

export default function SettingsLoading() {
  return <SuspenseLoadingBridge variant="admin" />;
}
