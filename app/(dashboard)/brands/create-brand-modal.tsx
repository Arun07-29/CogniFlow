"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Loader2, X, Building2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createBrandWorkspaceAction } from "@/lib/actions/brands";

export function CreateBrandModal() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [industry, setIndustry] = React.useState("");
  const [websiteUrl, setWebsiteUrl] = React.useState("");
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const resetForm = () => {
    setName("");
    setIndustry("");
    setWebsiteUrl("");
    setError(null);
  };

  const handleClose = () => {
    if (isSaving) return;
    setOpen(false);
    resetForm();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);

    try {
      const result = await createBrandWorkspaceAction({
        name,
        industry: industry || null,
        websiteUrl: websiteUrl || null,
      });

      if (!result.success) {
        setError(result.error || "Unable to create brand workspace.");
        return;
      }

      setOpen(false);
      resetForm();
      router.refresh();
    } catch {
      setError("Unexpected error creating brand workspace.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        size="sm"
        onClick={() => setOpen(true)}
        className="h-9 px-3.5 text-xs font-semibold gap-1.5 shadow-2xs"
      >
        <Plus className="size-3.5" />
        <span>Add Brand</span>
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in-0 duration-150"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-brand-dialog-title"
        >
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-border/70 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Building2 className="size-4" />
                </div>
                <div>
                  <h2
                    id="create-brand-dialog-title"
                    className="text-sm font-semibold text-foreground"
                  >
                    Create Brand Workspace
                  </h2>
                  <p className="text-[11px] text-muted-foreground">
                    Add a new client workspace to organize influencers and outreach.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                disabled={isSaving}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                aria-label="Close create brand modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3.5">
              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                  <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="new-brand-name"
                  className="text-xs font-semibold text-foreground"
                >
                  Brand Name <span className="text-destructive">*</span>
                </label>
                <input
                  id="new-brand-name"
                  type="text"
                  required
                  maxLength={255}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Rundown Creative"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="new-brand-industry"
                  className="text-xs font-semibold text-foreground"
                >
                  Category / Industry
                </label>
                <input
                  id="new-brand-industry"
                  type="text"
                  maxLength={100}
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="e.g. Creative Agency, Beauty, Lifestyle"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="new-brand-website"
                  className="text-xs font-semibold text-foreground"
                >
                  Website URL (Optional)
                </label>
                <input
                  id="new-brand-website"
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
                />
              </div>

              <div className="mt-2 flex items-center justify-end gap-2 border-t border-border/70 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleClose}
                  disabled={isSaving}
                  className="text-xs h-8"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSaving || !name.trim()}
                  className="text-xs h-8 font-semibold min-w-[110px]"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin mr-1.5" />
                      Creating...
                    </>
                  ) : (
                    "Create Brand"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
