import * as React from "react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";

export default function DashboardLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="h-7 w-52 rounded-md bg-muted animate-pulse" />
        <div className="h-4 w-80 max-w-full rounded-md bg-muted/70 animate-pulse" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <Card key={idx} className="border-border/80 bg-card p-5 shadow-xs">
            <div className="h-4 w-32 rounded bg-muted animate-pulse mb-3" />
            <div className="h-7 w-16 rounded bg-muted/80 animate-pulse mb-2" />
            <div className="h-3 w-48 rounded bg-muted/50 animate-pulse" />
          </Card>
        ))}
      </div>

      <Card className="border-border/80 bg-card shadow-xs">
        <CardHeader className="p-5 pb-3 border-b border-border/50">
          <div className="h-5 w-56 rounded bg-muted animate-pulse" />
        </CardHeader>
        <CardContent className="p-5 grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div key={idx} className="h-14 rounded-lg bg-muted/40 animate-pulse" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
