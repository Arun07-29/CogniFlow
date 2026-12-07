import * as React from "react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";

export default function CampaignsLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="h-7 w-44 rounded-md bg-muted animate-pulse" />
          <div className="h-4 w-80 max-w-full rounded-md bg-muted/70 animate-pulse" />
        </div>
        <div className="h-8 w-32 rounded-md bg-muted animate-pulse" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Card key={idx} className="border-border/80 bg-card shadow-xs">
            <CardHeader className="p-5 pb-3 flex flex-col gap-2">
              <div className="h-5 w-28 rounded bg-muted animate-pulse" />
              <div className="h-5 w-48 rounded bg-muted/80 animate-pulse" />
              <div className="h-3 w-36 rounded bg-muted/50 animate-pulse" />
            </CardHeader>
            <CardContent className="p-5 pt-3 flex flex-col gap-3 border-t border-border/50">
              <div className="h-12 rounded-lg bg-muted/40 animate-pulse" />
              <div className="h-8 rounded-md bg-muted/60 animate-pulse" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
