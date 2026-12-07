"use client";

import * as React from "react";
import {
  X,
  Upload,
  FileSpreadsheet,
  Loader2,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { useWorkspace } from "@/components/layout/workspace-provider";
import {
  executeExcelImportAction,
  inspectExcelImportAction,
} from "@/lib/actions/excel-import";
import {
  CANONICAL_OUTREACH_STATUSES,
  OUTREACH_STATUS_LABELS,
} from "@/lib/outreach-validation";
import type { ExcelColumnHeader } from "@/lib/excel-import";
import type {
  CanonicalOutreachStatus,
  ExcelOutreachDetectionState,
  ExcelPreviewSummary,
  ExcelRowClassification,
  ImportColumnMapping,
  ImportExecutionReport,
} from "@/types";

interface ExcelImportModalProps {
  onClose: () => void;
  onCompleted: () => void;
}

type PreviewFilter = "all" | "ready" | "review" | "duplicates" | "invalid";

const OPTIONAL_MAPPING_FIELDS: Array<{
  key: keyof Omit<ImportColumnMapping, "name" | "handle">;
  label: string;
}> = [
  { key: "profileUrl", label: "Profile URL" },
  { key: "niche", label: "Niche" },
  { key: "location", label: "Location" },
  { key: "email", label: "Email" },
  { key: "followerCount", label: "Followers" },
  { key: "avgLikes", label: "Avg Likes" },
  { key: "avgComments", label: "Avg Comments" },
  { key: "engagementRate", label: "Engagement (%)" },
  { key: "metricsSource", label: "Metrics Source" },
  { key: "generalNotes", label: "General Notes" },
  { key: "internalNotes", label: "Brand Internal Notes" },
  { key: "fitScore", label: "Fit Score (1–100)" },
  { key: "outreachStatus", label: "Outreach Status" },
  { key: "outreachSent", label: "Outreach: Sent / Contacted" },
  { key: "outreachSeen", label: "Outreach: Seen / Read" },
  { key: "outreachReplied", label: "Outreach: Replied" },
  { key: "outreachInterested", label: "Outreach: Interested" },
  { key: "outreachNotInterested", label: "Outreach: Not Interested" },
  { key: "outreachFollowUp", label: "Outreach: Follow-up Needed" },
  { key: "outreachCollaborating", label: "Outreach: Collaborating" },
];

function getOutreachBadge(
  status: CanonicalOutreachStatus,
  state: ExcelOutreachDetectionState
) {
  if (state === "review_required") {
    return (
      <Badge
        variant="outline"
        className="text-[10px] border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
      >
        Needs Review
      </Badge>
    );
  }
  if (state === "no_status_info") {
    return (
      <Badge variant="secondary" className="text-[10px] text-muted-foreground">
        No Info (Not Contacted)
      </Badge>
    );
  }
  const colorClass =
    status === "collaborating"
      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
      : status === "interested" || status === "replied"
        ? "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30"
        : status === "not_interested"
          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
          : status === "follow_up_needed"
            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
            : "bg-primary/10 text-primary border-primary/30";
  return (
    <Badge variant="outline" className={`text-[10px] ${colorClass}`}>
      {OUTREACH_STATUS_LABELS[status]}
    </Badge>
  );
}

function getClassificationBadge(classification: ExcelRowClassification) {
  switch (classification) {
    case "valid_new":
      return (
        <Badge className="text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
          New Creator
        </Badge>
      );
    case "valid_link_existing":
      return (
        <Badge className="text-[10px] bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
          Link Existing
        </Badge>
      );
    case "duplicate_in_file":
      return (
        <Badge variant="secondary" className="text-[10px]">
          In-File Duplicate
        </Badge>
      );
    case "duplicate_existing_brand":
      return (
        <Badge variant="outline" className="text-[10px] text-amber-600 border-amber-500/30 bg-amber-500/10">
          Already in Brand
        </Badge>
      );
    case "invalid":
      return (
        <Badge variant="outline" className="text-[10px] text-destructive border-destructive/40 bg-destructive/10">
          Invalid
        </Badge>
      );
  }
}

export function ExcelImportModal({
  onClose,
  onCompleted,
}: ExcelImportModalProps) {
  const { brands, activeBrand } = useWorkspace();

  const defaultBrandId = React.useMemo(() => {
    return activeBrand?.id ?? brands[0]?.id ?? "";
  }, [brands, activeBrand?.id]);

  const [step, setStep] = React.useState<"upload" | "preview" | "report">("upload");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [targetBrandId, setTargetBrandId] = React.useState<string>(defaultBrandId);
  const [sheetNames, setSheetNames] = React.useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = React.useState<string>("");
  const [headers, setHeaders] = React.useState<ExcelColumnHeader[]>([]);
  const [mapping, setMapping] = React.useState<ImportColumnMapping | null>(null);
  const [statusOverrides, setStatusOverrides] = React.useState<
    Record<number, CanonicalOutreachStatus>
  >({});
  const [preview, setPreview] = React.useState<ExcelPreviewSummary | null>(null);
  const [previewFilter, setPreviewFilter] = React.useState<PreviewFilter>("all");
  const [confirmed, setConfirmed] = React.useState(false);
  const [report, setReport] = React.useState<ImportExecutionReport | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const targetBrandName = React.useMemo(
    () => brands.find((b) => b.id === targetBrandId)?.name ?? "Selected Brand",
    [brands, targetBrandId]
  );

  const runInspection = React.useCallback(
    (
      file: File,
      brandId: string,
      sheetOverride?: string,
      mappingOverride?: ImportColumnMapping | null,
      overridesMap?: Record<number, CanonicalOutreachStatus>
    ) => {
      setError(null);
      setConfirmed(false);

      const formData = new FormData();
      formData.set("file", file);
      formData.set("targetBrandId", brandId);
      if (sheetOverride) {
        formData.set("sheetName", sheetOverride);
      }
      if (mappingOverride) {
        formData.set("mappingJson", JSON.stringify(mappingOverride));
      }
      if (overridesMap && Object.keys(overridesMap).length > 0) {
        formData.set("statusOverridesJson", JSON.stringify(overridesMap));
      }

      startTransition(async () => {
        const res = await inspectExcelImportAction(formData);
        if (!res.success || !res.preview || !res.mapping || !res.headers) {
          setError(res.error || "Unable to inspect Excel workbook.");
          return;
        }

        setSheetNames(res.sheetNames ?? []);
        setSelectedSheet(res.selectedSheet ?? "");
        setHeaders(res.headers);
        setMapping(res.mapping);
        setPreview(res.preview);
        setStep("preview");
      });
    },
    []
  );

  const handleInspectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError("Please select an .xlsx Excel file.");
      return;
    }
    if (!targetBrandId) {
      setError("Please select a target brand workspace.");
      return;
    }
    setStatusOverrides({});
    runInspection(selectedFile, targetBrandId);
  };

  const handleWorksheetChange = (nextSheet: string) => {
    if (!selectedFile) return;
    setSelectedSheet(nextSheet);
    setStatusOverrides({});
    runInspection(selectedFile, targetBrandId, nextSheet, null, {});
  };

  const handleBrandChangeInPreview = (nextBrandId: string) => {
    setTargetBrandId(nextBrandId);
    if (!selectedFile) return;
    setStatusOverrides({});
    runInspection(selectedFile, nextBrandId, selectedSheet, mapping, {});
  };

  const handleMappingFieldChange = (
    field: keyof ImportColumnMapping,
    value: string
  ) => {
    setMapping((prev) => {
      if (!prev) return prev;
      if (field === "name" || field === "handle") {
        return { ...prev, [field]: value };
      }
      return { ...prev, [field]: value || null };
    });
    setConfirmed(false);
  };

  const handleRowStatusOverride = (rowNumber: number, nextValue: string) => {
    if (!selectedFile || !mapping) return;
    const nextOverrides = { ...statusOverrides };
    if (!nextValue) {
      delete nextOverrides[rowNumber];
    } else {
      nextOverrides[rowNumber] = nextValue as CanonicalOutreachStatus;
    }
    setStatusOverrides(nextOverrides);
    runInspection(
      selectedFile,
      targetBrandId,
      selectedSheet,
      mapping,
      nextOverrides
    );
  };

  const handleExecuteImport = () => {
    if (!selectedFile || !mapping || !selectedSheet || !targetBrandId) return;
    if (!confirmed) {
      setError("Please confirm the import summary before writing to Supabase.");
      return;
    }

    setError(null);
    const formData = new FormData();
    formData.set("file", selectedFile);
    formData.set("targetBrandId", targetBrandId);
    formData.set("sheetName", selectedSheet);
    formData.set("mappingJson", JSON.stringify(mapping));
    if (Object.keys(statusOverrides).length > 0) {
      formData.set("statusOverridesJson", JSON.stringify(statusOverrides));
    }
    formData.set("confirmed", "true");

    startTransition(async () => {
      const res = await executeExcelImportAction(formData);
      if (!res.success || !res.report) {
        setError(res.error || "Excel import failed.");
        return;
      }

      setReport(res.report);
      setStep("report");
      onCompleted();
    });
  };

  const readyToImportCount = preview
    ? preview.validNewCount + preview.validLinkExistingCount
    : 0;
  const actionableRowCount = preview
    ? readyToImportCount + preview.existingStatusUpdateCount
    : 0;
  const duplicateCount = preview
    ? preview.duplicateInFileCount + preview.duplicateExistingBrandCount
    : 0;

  const filteredPreviewRows = React.useMemo(() => {
    if (!preview) return [];
    return preview.rows.filter((row) => {
      if (previewFilter === "ready") {
        return (
          row.classification === "valid_new" ||
          row.classification === "valid_link_existing"
        );
      }
      if (previewFilter === "review") {
        return row.outreachDetectionState === "review_required";
      }
      if (previewFilter === "duplicates") {
        return (
          row.classification === "duplicate_in_file" ||
          row.classification === "duplicate_existing_brand"
        );
      }
      if (previewFilter === "invalid") {
        return row.classification === "invalid";
      }
      return true;
    });
  }, [preview, previewFilter]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-import-title"
    >
      <Card className="w-full max-w-4xl max-h-[92vh] flex flex-col border-border bg-card shadow-xl">
        <CardHeader className="p-5 pb-3 border-b border-border/60 flex flex-row items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <FileSpreadsheet className="size-4.5" />
            </div>
            <div>
              <CardTitle id="excel-import-title" className="text-base font-semibold">
                Import Influencers from Excel (.xlsx)
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                {step === "upload" &&
                  "Upload an .xlsx workbook and choose the target brand workspace."}
                {step === "preview" &&
                  "Verify worksheet, column mapping, duplicates, and validation before confirming import."}
                {step === "report" &&
                  "Import execution complete and logged in import_jobs."}
              </CardDescription>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close modal"
          >
            <X className="size-4" />
          </Button>
        </CardHeader>

        <CardContent className="p-5 overflow-y-auto flex flex-col gap-5 text-xs flex-1">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          {/* STEP 1: Upload & Brand Selection */}
          {step === "upload" && (
            <form onSubmit={handleInspectSubmit} className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-foreground" htmlFor="import-brand">
                  Target Brand Workspace <span className="text-destructive">*</span>
                </label>
                <select
                  id="import-brand"
                  value={targetBrandId}
                  onChange={(e) => setTargetBrandId(e.target.value)}
                  disabled={isPending}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  {brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name} ({brand.industry || brand.slug})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-muted-foreground">
                  Imported creators are added to your organization catalog, linked to{" "}
                  <strong className="text-foreground">{targetBrandName}</strong>, and
                  initialized with a baseline <code className="font-mono">not_contacted</code>{" "}
                  outreach record when none exists.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-semibold text-foreground" htmlFor="import-file">
                  Excel Workbook (.xlsx, max 5 MB) <span className="text-destructive">*</span>
                </label>
                <label
                  htmlFor="import-file"
                  className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 p-8 cursor-pointer hover:bg-muted/35 transition-colors text-center"
                >
                  <Upload className="size-6 text-primary" />
                  {selectedFile ? (
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold text-foreground">
                        {selectedFile.name}
                      </span>
                      <span className="text-[11px] text-muted-foreground font-mono">
                        {(selectedFile.size / 1024).toFixed(1)} KB · Ready to parse
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium text-foreground">
                        Click to choose an .xlsx workbook
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        Parsed and validated securely on the server before any write
                      </span>
                    </div>
                  )}
                  <input
                    id="import-file"
                    type="file"
                    accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    disabled={isPending}
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      setSelectedFile(file);
                      setError(null);
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onClose}
                  disabled={isPending}
                  className="text-xs h-8"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isPending || !selectedFile || !targetBrandId}
                  className="text-xs h-8 gap-1.5"
                >
                  {isPending ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <ArrowRight className="size-3.5" />
                  )}
                  <span>Parse & Preview Workbook</span>
                </Button>
              </div>
            </form>
          )}

          {/* STEP 2: Worksheet, Column Mapping, Validation Preview & Explicit Confirmation */}
          {step === "preview" && preview && mapping && (
            <div className="flex flex-col gap-4">
              {/* Worksheet & Target Brand selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-border/80 bg-muted/20 p-3.5">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Workbook File
                  </label>
                  <div className="font-semibold text-foreground truncate py-1">
                    {selectedFile?.name}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Worksheet
                  </label>
                  <select
                    value={selectedSheet}
                    disabled={isPending}
                    onChange={(e) => handleWorksheetChange(e.target.value)}
                    className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                  >
                    {sheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Target Brand
                  </label>
                  <select
                    value={targetBrandId}
                    disabled={isPending}
                    onChange={(e) => handleBrandChangeInPreview(e.target.value)}
                    className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Column Mapping */}
              <details className="rounded-xl border border-border/80 bg-card p-3.5">
                <summary className="cursor-pointer font-semibold text-foreground flex items-center justify-between">
                  <span>
                    Column Mapping ({headers.length} columns detected)
                  </span>
                  <span className="text-[11px] font-normal text-muted-foreground">
                    Click to adjust column mappings
                  </span>
                </summary>

                <div className="mt-3 pt-3 border-t border-border/60 flex flex-col gap-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-semibold text-foreground">
                        Creator Name <span className="text-destructive">*</span>
                      </label>
                      <select
                        value={mapping.name}
                        disabled={isPending}
                        onChange={(e) =>
                          handleMappingFieldChange("name", e.target.value)
                        }
                        className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                      >
                        {headers.map((h) => (
                          <option key={h.key} value={h.key}>
                            {h.columnLetter}: {h.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-semibold text-foreground">
                        Instagram Handle / URL <span className="text-destructive">*</span>
                      </label>
                      <select
                        value={mapping.handle}
                        disabled={isPending}
                        onChange={(e) =>
                          handleMappingFieldChange("handle", e.target.value)
                        }
                        className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                      >
                        {headers.map((h) => (
                          <option key={h.key} value={h.key}>
                            {h.columnLetter}: {h.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {OPTIONAL_MAPPING_FIELDS.map((field) => (
                      <div key={field.key} className="flex flex-col gap-1">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          {field.label}
                        </label>
                        <select
                          value={mapping[field.key] ?? ""}
                          disabled={isPending}
                          onChange={(e) =>
                            handleMappingFieldChange(field.key, e.target.value)
                          }
                          className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                        >
                          <option value="">— Not Mapped —</option>
                          {headers.map((h) => (
                            <option key={h.key} value={h.key}>
                              {h.columnLetter}: {h.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={isPending || !selectedFile}
                      onClick={() =>
                        selectedFile &&
                        runInspection(
                          selectedFile,
                          targetBrandId,
                          selectedSheet,
                          mapping,
                          statusOverrides
                        )
                      }
                      className="gap-1.5 text-xs"
                    >
                      <RefreshCw className="size-3" />
                      <span>Re-Validate Mapping</span>
                    </Button>
                  </div>
                </div>
              </details>

              {/* Validation Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="rounded-lg border border-border/80 bg-muted/20 p-3">
                  <div className="text-[11px] text-muted-foreground">Total Rows</div>
                  <div className="text-lg font-bold font-mono text-foreground">
                    {preview.totalRows}
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    New Creators
                  </div>
                  <div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-300">
                    {preview.validNewCount}
                  </div>
                </div>
                <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3">
                  <div className="text-[11px] text-sky-700 dark:text-sky-300">
                    Link Existing
                  </div>
                  <div className="text-lg font-bold font-mono text-sky-700 dark:text-sky-300">
                    {preview.validLinkExistingCount}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                  <div className="text-[11px] text-amber-700 dark:text-amber-300">
                    Duplicates / Skipped
                  </div>
                  <div className="text-lg font-bold font-mono text-amber-700 dark:text-amber-300">
                    {duplicateCount}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {preview.duplicateInFileCount} in-file ·{" "}
                    {preview.duplicateExistingBrandCount} in brand
                  </div>
                </div>
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3">
                  <div className="text-[11px] text-destructive">Invalid</div>
                  <div className="text-lg font-bold font-mono text-destructive">
                    {preview.invalidCount}
                  </div>
                </div>
              </div>

              {/* Outreach Status Detection Summary */}
              <div className="rounded-xl border border-border/80 bg-muted/15 p-3 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-foreground">
                    Outreach Status Detection
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {preview.detectedOutreachColumns.length > 0 ? (
                      preview.detectedOutreachColumns.map((col) => (
                        <Badge
                          key={col.key}
                          variant="outline"
                          className="text-[10px] font-normal bg-background"
                        >
                          {col.label}: <span className="font-mono ml-1">{col.header}</span>
                        </Badge>
                      ))
                    ) : (
                      <span className="text-muted-foreground">
                        No outreach columns detected — new records default to Not Contacted
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <Badge variant="outline" className="bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
                    Detected Statuses: {preview.withOutreachStatusCount}
                  </Badge>
                  <Badge variant="outline" className="bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300">
                    Existing Updates: {preview.existingStatusUpdateCount}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      preview.manualReviewCount > 0
                        ? "bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300"
                        : "text-muted-foreground"
                    }
                  >
                    Manual Review: {preview.manualReviewCount}
                  </Badge>
                  <Badge variant="secondary" className="text-muted-foreground">
                    No Status Info: {preview.noOutreachStatusCount}
                  </Badge>
                  {CANONICAL_OUTREACH_STATUSES.filter(
                    (status) => (preview.outreachStatusCounts[status] ?? 0) > 0
                  ).map((status) => (
                    <Badge key={status} variant="outline" className="text-[10px]">
                      {OUTREACH_STATUS_LABELS[status]}: {preview.outreachStatusCounts[status]}
                    </Badge>
                  ))}
                </div>
              </div>

              {/* Filter Tabs & Preview Table */}
              <div className="rounded-xl border border-border/80 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/30 px-3 py-2 border-b border-border/60">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: "all", label: `All (${preview.totalRows})` },
                        { id: "ready", label: `Ready (${readyToImportCount})` },
                        { id: "review", label: `Review Needed (${preview.manualReviewCount})` },
                        { id: "duplicates", label: `Duplicates (${duplicateCount})` },
                        { id: "invalid", label: `Invalid (${preview.invalidCount})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPreviewFilter(tab.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          previewFilter === tab.id
                            ? "bg-primary text-primary-foreground"
                            : "bg-background/70 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Showing {filteredPreviewRows.length} rows
                  </span>
                </div>

                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-card border-b border-border/60 text-muted-foreground">
                      <tr>
                        <th className="py-2 px-3 w-12">Row</th>
                        <th className="py-2 px-3">Name</th>
                        <th className="py-2 px-3">Normalized Handle</th>
                        <th className="py-2 px-3">Row Status</th>
                        <th className="py-2 px-3">Outreach Status</th>
                        <th className="py-2 px-3">Notes / Validation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {filteredPreviewRows.map((row) => {
                        const canOverrideStatus =
                          row.classification === "valid_new" ||
                          row.classification === "valid_link_existing" ||
                          row.classification === "duplicate_existing_brand";

                        return (
                          <tr key={row.rowNumber} className="hover:bg-muted/20">
                            <td className="py-2 px-3 font-mono text-muted-foreground">
                              {row.rowNumber}
                            </td>
                            <td className="py-2 px-3 font-medium text-foreground">
                              {row.rawName || "—"}
                            </td>
                            <td className="py-2 px-3 font-mono">
                              {row.normalizedHandle
                                ? `@${row.normalizedHandle}`
                                : row.rawHandle || "—"}
                            </td>
                            <td className="py-2 px-3">
                              {getClassificationBadge(row.classification)}
                            </td>
                            <td className="py-2 px-3">
                              <div className="flex flex-col gap-1">
                                <div className="flex flex-wrap items-center gap-1">
                                  {row.existingOutreachStatus && (
                                    <span className="text-[10px] text-muted-foreground font-mono">
                                      CRM: {OUTREACH_STATUS_LABELS[row.existingOutreachStatus]}
                                    </span>
                                  )}
                                  {getOutreachBadge(
                                    row.detectedOutreachStatus,
                                    row.outreachDetectionState
                                  )}
                                  {row.willUpdateExistingStatus && (
                                    <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                      (Will update)
                                    </span>
                                  )}
                                </div>
                                {canOverrideStatus && (
                                  <select
                                    aria-label={`Override outreach status for row ${row.rowNumber}`}
                                    value={statusOverrides[row.rowNumber] ?? ""}
                                    disabled={isPending}
                                    onChange={(e) =>
                                      handleRowStatusOverride(row.rowNumber, e.target.value)
                                    }
                                    className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] text-foreground max-w-[140px]"
                                  >
                                    <option value="">Auto-detected</option>
                                    {CANONICAL_OUTREACH_STATUSES.map((status) => (
                                      <option key={status} value={status}>
                                        Set: {OUTREACH_STATUS_LABELS[status]}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-[11px] text-muted-foreground">
                              {[row.reason, row.outreachReason].filter(Boolean).join(" · ") || "Valid"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Explicit Confirmation */}
              <div className="rounded-xl border border-border bg-muted/20 p-3.5 flex flex-col gap-3">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    disabled={isPending || actionableRowCount === 0}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="mt-0.5 rounded border-border"
                  />
                  <span className="text-xs text-foreground leading-relaxed">
                    I confirm importing{" "}
                    <strong>{readyToImportCount}</strong> valid creators into{" "}
                    <strong>{targetBrandName}</strong> ({preview.validNewCount} new
                    creators, {preview.validLinkExistingCount} existing catalog links)
                    {preview.existingStatusUpdateCount > 0 ? (
                      <>
                        {" "}and safely advancing{" "}
                        <strong>{preview.existingStatusUpdateCount}</strong> existing
                        outreach statuses
                      </>
                    ) : null}
                    . Existing influencer profiles, brand associations, and more advanced
                    outreach statuses will not be overwritten or downgraded, and no
                    fake outreach messages will be created.
                  </span>
                </label>

                <div className="flex items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setStep("upload");
                      setConfirmed(false);
                      setError(null);
                    }}
                    disabled={isPending}
                    className="text-xs h-8"
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isPending || !confirmed || actionableRowCount === 0}
                    onClick={handleExecuteImport}
                    className="text-xs h-8 gap-1.5"
                  >
                    {isPending && <Loader2 className="size-3.5 animate-spin" />}
                    <span>
                      {isPending
                        ? "Importing to Supabase..."
                        : readyToImportCount > 0
                          ? `Confirm & Import ${readyToImportCount} Creators`
                          : `Confirm & Update ${preview.existingStatusUpdateCount} Statuses`}
                    </span>
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Final Import Report */}
          {step === "report" && report && (
            <div className="flex flex-col gap-4">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-start gap-3">
                <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="flex flex-col gap-1">
                  <div className="font-semibold text-sm text-foreground">
                    Import Completed — {report.brandName}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Workbook <strong className="text-foreground">{report.fileName}</strong>{" "}
                    processed. Job ID:{" "}
                    <code className="font-mono text-[11px]">{report.jobId}</code>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-border p-3 bg-muted/15">
                  <div className="text-[11px] text-muted-foreground">Total Rows</div>
                  <div className="text-xl font-bold font-mono">{report.totalRows}</div>
                </div>
                <div className="rounded-lg border border-emerald-500/30 p-3 bg-emerald-500/10">
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    Imported
                  </div>
                  <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-300">
                    {report.importedRows}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {report.createdNewCount} new · {report.linkedExistingCount} linked
                  </div>
                </div>
                <div className="rounded-lg border border-amber-500/30 p-3 bg-amber-500/10">
                  <div className="text-[11px] text-amber-700 dark:text-amber-300">
                    Duplicates Skipped
                  </div>
                  <div className="text-xl font-bold font-mono text-amber-700 dark:text-amber-300">
                    {report.duplicateRows}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {report.duplicateInFileCount} in-file ·{" "}
                    {report.duplicateExistingBrandCount} in brand
                  </div>
                </div>
                <div className="rounded-lg border border-destructive/30 p-3 bg-destructive/10">
                  <div className="text-[11px] text-destructive">Row Errors</div>
                  <div className="text-xl font-bold font-mono text-destructive">
                    {report.errorRows}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-sky-500/30 p-3 bg-sky-500/10">
                  <div className="text-[11px] text-sky-700 dark:text-sky-300">
                    Outreach Statuses Imported
                  </div>
                  <div className="text-xl font-bold font-mono text-sky-700 dark:text-sky-300">
                    {report.outreachStatusesImportedCount}
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-500/30 p-3 bg-emerald-500/10">
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    Existing Statuses Updated
                  </div>
                  <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-300">
                    {report.existingStatusesUpdatedCount}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-500/30 p-3 bg-amber-500/10">
                  <div className="text-[11px] text-amber-700 dark:text-amber-300">
                    Manual Review Needed
                  </div>
                  <div className="text-xl font-bold font-mono text-amber-700 dark:text-amber-300">
                    {report.manualReviewCount}
                  </div>
                </div>
                <div className="rounded-lg border border-border p-3 bg-muted/15">
                  <div className="text-[11px] text-muted-foreground">
                    No Status Info
                  </div>
                  <div className="text-xl font-bold font-mono">
                    {report.noStatusInfoCount}
                  </div>
                </div>
              </div>

              {(report.errors.length > 0 ||
                report.duplicates.length > 0 ||
                report.manualReviewItems.length > 0) && (
                <div className="rounded-xl border border-border overflow-hidden">
                  <div className="bg-muted/30 px-3 py-2 border-b border-border/60 font-semibold text-xs flex items-center gap-1.5">
                    <AlertTriangle className="size-3.5 text-amber-500" />
                    <span>Manual Status Reviews, Skipped Duplicates & Row Errors</span>
                  </div>
                  <div className="max-h-56 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-card border-b border-border/60 text-muted-foreground">
                        <tr>
                          <th className="py-2 px-3 w-14">Row</th>
                          <th className="py-2 px-3">Name</th>
                          <th className="py-2 px-3">Handle</th>
                          <th className="py-2 px-3">Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {report.errors.map((item, idx) => (
                          <tr key={`err-${idx}`} className="bg-destructive/5">
                            <td className="py-2 px-3 font-mono">{item.rowNumber}</td>
                            <td className="py-2 px-3">{item.name}</td>
                            <td className="py-2 px-3 font-mono">{item.handle}</td>
                            <td className="py-2 px-3 text-destructive">{item.reason}</td>
                          </tr>
                        ))}
                        {report.manualReviewItems.map((item, idx) => (
                          <tr key={`rev-${idx}`} className="bg-amber-500/5">
                            <td className="py-2 px-3 font-mono text-amber-700 dark:text-amber-300">
                              {item.rowNumber}
                            </td>
                            <td className="py-2 px-3">{item.name}</td>
                            <td className="py-2 px-3 font-mono">{item.handle}</td>
                            <td className="py-2 px-3 text-amber-700 dark:text-amber-300">
                              {item.reason}
                            </td>
                          </tr>
                        ))}
                        {report.duplicates.map((item, idx) => (
                          <tr key={`dup-${idx}`}>
                            <td className="py-2 px-3 font-mono text-muted-foreground">
                              {item.rowNumber}
                            </td>
                            <td className="py-2 px-3">{item.name}</td>
                            <td className="py-2 px-3 font-mono">{item.handle}</td>
                            <td className="py-2 px-3 text-muted-foreground">
                              {item.reason}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={onClose}
                  className="text-xs h-8"
                >
                  Done
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
