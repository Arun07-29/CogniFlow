import * as React from "react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";

export default function AIStudioLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="h-7 w-56 rounded-md bg-muted animate-pulse" />
        <div className="h-4 w-96 max-w-full rounded-md bg-muted/70 animate-pulse" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 border-border/80 bg-card shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-border/50">
            <div className="h-5 w-40 rounded bg-muted animate-pulse" />
          </CardHeader>
          <CardContent className="p-5 flex flex-col gap-4">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="h-10 rounded-lg bg-muted/50 animate-pulse" />
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7 border-border/80 bg-card shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-border/50">
            <div className="h-5 w-48 rounded bg-muted animate-pulse" />
          </CardHeader>
          <CardContent className="p-5 flex flex-col gap-4">
            <div className="h-48 rounded-xl bg-muted/40 animate-pulse" />
            <div className="h-24 rounded-xl bg-muted/30 animate-pulse" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
