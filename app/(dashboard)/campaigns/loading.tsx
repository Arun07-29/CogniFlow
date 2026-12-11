import { SuspenseLoadingBridge } from "@/components/ui/global-loading-provider";

export default function CampaignsLoading() {
  return <SuspenseLoadingBridge variant="admin" />;
}
