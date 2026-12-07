import * as React from "react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";

export default function SettingsLoading() {
  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div className="flex flex-col gap-2">
        <div className="h-7 w-44 rounded-md bg-muted animate-pulse" />
        <div className="h-4 w-96 max-w-full rounded-md bg-muted/70 animate-pulse" />
      </div>

      {Array.from({ length: 3 }).map((_, idx) => (
        <Card key={idx} className="border-border/80 bg-card shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-border/50 space-y-2">
            <div className="h-4 w-40 rounded bg-muted animate-pulse" />
            <div className="h-3.5 w-64 rounded bg-muted/70 animate-pulse" />
          </CardHeader>
          <CardContent className="p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="h-10 rounded-lg bg-muted/50 animate-pulse" />
              <div className="h-10 rounded-lg bg-muted/50 animate-pulse" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
