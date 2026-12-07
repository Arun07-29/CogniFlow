"use client";

import * as React from "react";
import { FileSpreadsheet, ChevronDown, ChevronUp, AlertCircle } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { ImportJobRecord, ImportStatus } from "@/types";

interface ImportHistoryPanelProps {
  jobs: ImportJobRecord[];
  error?: string;
}

function getStatusBadge(status: ImportStatus) {
  switch (status) {
    case "completed":
      return (
        <Badge
          variant="outline"
          className="text-[10px] border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
        >
          completed
        </Badge>
      );
    case "processing":
      return (
        <Badge
          variant="outline"
          className="text-[10px] border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
        >
          processing
        </Badge>
      );
    case "failed":
      return (
        <Badge
          variant="outline"
          className="text-[10px] border-destructive/40 bg-destructive/10 text-destructive"
        >
          failed
        </Badge>
      );
    default:
      return (
        <Badge variant="secondary" className="text-[10px]">
          {status}
        </Badge>
      );
  }
}

export function ImportHistoryPanel({ jobs, error }: ImportHistoryPanelProps) {
  const [expandedJobId, setExpandedJobId] = React.useState<string | null>(null);

  return (
    <Card className="border-border/80 bg-card shadow-xs overflow-hidden">
      <CardHeader className="p-4 border-b border-border/60 flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <FileSpreadsheet className="size-4 text-primary" />
            <span>Spreadsheet Import History</span>
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">
            Audit trail of Excel workbook imports recorded in <code className="font-mono">import_jobs</code>
          </CardDescription>
        </div>
        <span className="text-xs font-mono text-muted-foreground">
          {jobs.length} {jobs.length === 1 ? "Job" : "Jobs"}
        </span>
      </CardHeader>

      <CardContent className="p-0">
        {error ? (
          <div className="p-4 flex items-center gap-2 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : jobs.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground">
            No Excel imports have been executed yet.
          </div>
        ) : (
          <div className="divide-y divide-border/40 text-xs">
            {jobs.map((job) => {
              const issueCount =
                (job.errorLog?.errors?.length ?? 0) +
                (job.errorLog?.duplicates?.length ?? 0) +
                (job.errorLog?.manualReviewItems?.length ?? 0);
              const outreachImported =
                job.errorLog?.summary?.outreachStatusesImportedCount ?? 0;
              const outreachUpdated =
                job.errorLog?.summary?.existingStatusesUpdatedCount ?? 0;
              const manualReviewCount =
                job.errorLog?.summary?.manualReviewCount ?? 0;
              const isExpanded = expandedJobId === job.id;

              return (
                <div key={job.id} className="p-4 flex flex-col gap-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {job.fileName}
                      </span>
                      {job.brandName && (
                        <Badge variant="outline" className="text-[10px]">
                          {job.brandName}
                        </Badge>
                      )}
                      {getStatusBadge(job.status)}
                      {outreachImported > 0 && (
                        <Badge variant="outline" className="text-[10px] border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300">
                          Outreach: {outreachImported}
                        </Badge>
                      )}
                      {outreachUpdated > 0 && (
                        <Badge variant="outline" className="text-[10px] border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                          Updated: {outreachUpdated}
                        </Badge>
                      )}
                      {manualReviewCount > 0 && (
                        <Badge variant="outline" className="text-[10px] border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          Review: {manualReviewCount}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-muted-foreground">
                      <span>Total: {job.totalRows}</span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Imported: {job.importedRows}
                      </span>
                      <span className="text-amber-600 dark:text-amber-400">
                        Duplicates: {job.duplicateRows}
                      </span>
                      <span
                        className={
                          job.errorRows > 0 ? "text-destructive" : undefined
                        }
                      >
                        Errors: {job.errorRows}
                      </span>
                      <span>
                        {new Date(job.createdAt).toLocaleString("en-US", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      {issueCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedJobId(isExpanded ? null : job.id)
                          }
                          className="inline-flex items-center gap-1 text-primary hover:underline font-sans"
                        >
                          <span>Details ({issueCount})</span>
                          {isExpanded ? (
                            <ChevronUp className="size-3" />
                          ) : (
                            <ChevronDown className="size-3" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && job.errorLog && (
                    <div className="rounded-lg border border-border/70 bg-muted/20 p-3 max-h-48 overflow-y-auto flex flex-col gap-1.5 text-[11px]">
                      {(job.errorLog.errors ?? []).map((err, idx) => (
                        <div key={`e-${idx}`} className="text-destructive">
                          Row {err.rowNumber} ({err.handle}): {err.reason}
                        </div>
                      ))}
                      {(job.errorLog.manualReviewItems ?? []).map((rev, idx) => (
                        <div key={`r-${idx}`} className="text-amber-700 dark:text-amber-300">
                          Row {rev.rowNumber} ({rev.handle}): {rev.reason}
                        </div>
                      ))}
                      {(job.errorLog.duplicates ?? []).map((dup, idx) => (
                        <div key={`d-${idx}`} className="text-muted-foreground">
                          Row {dup.rowNumber} ({dup.handle}): {dup.reason}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
