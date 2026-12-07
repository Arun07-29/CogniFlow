import * as React from "react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";

export default function InfluencersLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="h-7 w-44 rounded-md bg-muted animate-pulse" />
          <div className="h-4 w-96 max-w-full rounded-md bg-muted/70 animate-pulse" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-8 w-20 rounded-md bg-muted animate-pulse" />
          <div className="h-8 w-28 rounded-md bg-muted animate-pulse" />
        </div>
      </div>

      <Card className="border-border/80 bg-card shadow-xs overflow-hidden">
        <CardHeader className="p-4 border-b border-border/60 flex flex-row items-center justify-between">
          <div className="h-8 w-80 max-w-full rounded-lg bg-muted animate-pulse" />
          <div className="h-4 w-32 rounded bg-muted/70 animate-pulse" />
        </CardHeader>
        <CardContent className="p-4 flex flex-col gap-3">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-12 rounded-lg bg-muted/40 animate-pulse"
            />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
