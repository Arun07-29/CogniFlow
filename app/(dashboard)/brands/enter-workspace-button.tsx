"use client";

import * as React from "react";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/layout/workspace-provider";

interface EnterWorkspaceButtonProps {
  brandId: string;
}

export function EnterWorkspaceButton({ brandId }: EnterWorkspaceButtonProps) {
  const { activeBrandId, isUpdating, selectBrand } = useWorkspace();
  const isActive = activeBrandId === brandId;

  return (
    <Button
      variant={isActive ? "secondary" : "outline"}
      size="sm"
      disabled={isUpdating || isActive}
      onClick={() => selectBrand(brandId)}
      className="w-full text-xs h-8"
    >
      {isActive ? (
        <>
          <Check className="size-3.5 mr-1 text-primary" />
          <span>Active Workspace</span>
        </>
      ) : (
        <>
          <span>Enter Workspace</span>
          <ArrowRight className="size-3.5 ml-1" />
        </>
      )}
    </Button>
  );
}
