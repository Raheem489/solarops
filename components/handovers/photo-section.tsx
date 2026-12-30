"use client";

import { useEffect, useState } from "react";

import { ImageButton } from "@/components/forms/image-button";
import { useOnline } from "@/hooks/use-online";
import { savePhoto } from "@/lib/db/handovers";
import { compressPhoto } from "@/lib/images";
import { fetchPhoto } from "@/lib/sync/controller";
import type { PhotoKind, SitePhoto } from "@/types/models";

const KINDS: { kind: PhotoKind; label: string }[] = [
  { kind: "db_box", label: "DB box" },
  { kind: "inverter", label: "Inverter setup" },
  { kind: "roof_array", label: "Roof array" },
];

export function PhotoSection({
  handoverId,
  photos,
  locked,
}: {
  handoverId: string;
  photos: SitePhoto[];
  locked: boolean;
}) {
  return (
    <ul className="grid gap-4 md:grid-cols-3">
      {KINDS.map(({ kind, label }) => (
        <PhotoCard
          key={kind}
          label={label}
          photo={photos.find((p) => p.kind === kind)}
          locked={locked}
          onPick={async (file) => savePhoto(handoverId, kind, await compressPhoto(file))}
        />
      ))}
    </ul>
  );
}

function PhotoCard({
  label,
  photo,
  locked,
  onPick,
}: {
  label: string;
  photo: SitePhoto | undefined;
  locked: boolean;
  onPick: (file: File) => Promise<void>;
}) {
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");

  async function pick(file: File) {
    setState("working");
    try {
      await onPick(file);
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  return (
    <li className="rounded-lg border p-4">
      <p className="mb-2 font-semibold">{label}</p>
      {photo?.blob && <BlobImage key={photo.id} blob={photo.blob} alt={label} />}
      {photo && !photo.blob && <CloudImage key={photo.id} id={photo.id} />}
      {locked ? (
        !photo && <p>No photo</p>
      ) : (
        <ImageButton
          label={
            state === "working"
              ? "Saving…"
              : `${photo ? "Retake" : "Add"} ${label} photo`
          }
          disabled={state === "working"}
          onPick={pick}
        />
      )}
      {state === "failed" && (
        <p role="alert" className="mt-2 text-sm font-semibold text-destructive">
          The photo was not saved. Try again, or check that this phone has free space.
        </p>
      )}
    </li>
  );
}

/** A photo taken on another device: downloaded only when viewed, to save data. */
function CloudImage({ id }: { id: string }) {
  const online = useOnline();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (online) fetchPhoto(id).catch(() => setFailed(true));
  }, [id, online]);
  return (
    <p className="mb-4">
      {!online
        ? "Connect to the internet to load this photo."
        : failed
          ? "This photo could not be loaded. Open this page again to retry."
          : "Loading photo…"}
    </p>
  );
}

function BlobImage({ blob, alt }: { blob: Blob; alt: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a photo stored on this device
    <img
      alt={alt}
      className="mb-4 aspect-[4/3] w-full rounded-md bg-muted object-cover"
      ref={(image) => {
        if (!image) return;
        const url = URL.createObjectURL(blob);
        image.src = url;
        return () => URL.revokeObjectURL(url);
      }}
    />
  );
}
