import * as React from "react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";

export default function ShowcaseLoading() {
  return (
    <div className="min-h-screen w-full bg-background text-foreground flex flex-col">
      <header className="h-16 w-full border-b border-border/80 bg-background/80 px-4 md:px-8 flex items-center justify-between">
        <div className="h-7 w-48 rounded-md bg-muted animate-pulse" />
        <div className="h-8 w-28 rounded-md bg-muted animate-pulse" />
      </header>
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-8 flex flex-col gap-8">
        <div className="h-28 rounded-2xl border border-border/80 bg-muted/30 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx} className="border-border/80 bg-card p-4 shadow-xs">
              <div className="h-4 w-28 rounded bg-muted animate-pulse mb-3" />
              <div className="h-7 w-14 rounded bg-muted/80 animate-pulse" />
            </Card>
          ))}
        </div>
        <Card className="border-border/80 bg-card shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-border/50">
            <div className="h-5 w-56 rounded bg-muted animate-pulse" />
          </CardHeader>
          <CardContent className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-28 rounded-xl bg-muted/30 animate-pulse" />
            ))}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
