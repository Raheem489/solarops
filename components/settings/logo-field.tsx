"use client";

import { useState } from "react";

import { ImageButton } from "@/components/forms/image-button";
import { Button } from "@/components/ui/button";
import { compressLogo } from "@/lib/images";

export function LogoField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");

  async function pick(file: File) {
    setState("working");
    try {
      onChange(await compressLogo(file));
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  return (
    <div>
      <p className="mb-2 font-semibold">Logo (optional)</p>
      <div className="flex flex-wrap items-center gap-4">
        {value && (
          // eslint-disable-next-line @next/next/no-img-element -- a local data: URL
          <img src={value} alt="Company logo" className="h-16 max-w-40 object-contain" />
        )}
        <ImageButton
          label={state === "working" ? "Preparing…" : value ? "Change logo" : "Add logo"}
          disabled={state === "working"}
          onPick={pick}
        />
        {value && (
          <Button type="button" variant="ghost" onClick={() => onChange(null)}>
            Remove
          </Button>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Shown on PDF quotes and certificates.</p>
      {state === "failed" && (
        <p role="alert" className="mt-1 text-sm font-semibold text-destructive">
          That image could not be used. Try a PNG or JPEG.
        </p>
      )}
    </div>
  );
}
