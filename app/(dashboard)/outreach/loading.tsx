import * as React from "react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";

export default function OutreachLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="h-7 w-56 rounded-md bg-muted animate-pulse" />
          <div className="h-4 w-96 max-w-full rounded-md bg-muted/70 animate-pulse" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-8 w-24 rounded-md bg-muted animate-pulse" />
        </div>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2.5">
        {Array.from({ length: 9 }).map((_, idx) => (
          <Card key={idx} className="border-border/80 bg-card p-3 shadow-xs">
            <div className="h-3 w-16 rounded bg-muted animate-pulse mb-2" />
            <div className="h-6 w-10 rounded bg-muted/80 animate-pulse" />
          </Card>
        ))}
      </div>

      <Card className="border-border/80 bg-card shadow-xs overflow-hidden">
        <CardHeader className="p-4 border-b border-border/60 flex flex-row items-center justify-between">
          <div className="h-8 w-80 max-w-full rounded-lg bg-muted animate-pulse" />
          <div className="h-4 w-36 rounded bg-muted/70 animate-pulse" />
        </CardHeader>
        <CardContent className="p-4 flex flex-col gap-3">
          {Array.from({ length: 6 }).map((_, idx) => (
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
