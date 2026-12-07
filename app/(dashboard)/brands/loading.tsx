import * as React from "react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";

export default function BrandsLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="h-7 w-48 rounded-md bg-muted animate-pulse" />
          <div className="h-4 w-80 max-w-full rounded-md bg-muted/70 animate-pulse" />
        </div>
        <div className="h-8 w-40 rounded-md bg-muted animate-pulse" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Card key={idx} className="border-border/80 bg-card shadow-xs">
            <CardHeader className="p-5 pb-3 space-y-3">
              <div className="flex items-center justify-between">
                <div className="size-10 rounded-lg bg-muted animate-pulse" />
                <div className="h-5 w-24 rounded-md bg-muted animate-pulse" />
              </div>
              <div className="h-5 w-32 rounded-md bg-muted animate-pulse" />
              <div className="h-3.5 w-24 rounded-md bg-muted/70 animate-pulse" />
            </CardHeader>
            <CardContent className="p-5 pt-2 flex flex-col gap-4">
              <div className="h-6 border-t border-border/50 pt-3 flex items-center justify-between">
                <div className="h-3.5 w-28 rounded bg-muted/70 animate-pulse" />
                <div className="h-3.5 w-6 rounded bg-muted animate-pulse" />
              </div>
              <div className="h-14 rounded-lg bg-muted/40 animate-pulse" />
              <div className="h-8 w-full rounded-md bg-muted animate-pulse" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
