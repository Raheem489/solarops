import imageCompression from "browser-image-compression";

export const MAX_PHOTO_BYTES = 300_000;

// The library's worker downloads its code from a CDN, which fails offline, so it stays off.
const OFFLINE = { useWebWorker: false };

/** Shrinks a site photo to under 300KB. Re-encoding also removes GPS and other metadata. */
export async function compressPhoto(file: File): Promise<Blob> {
  for (const maxWidthOrHeight of [1600, 1200, 800]) {
    const photo = await imageCompression(file, {
      ...OFFLINE,
      maxWidthOrHeight,
      maxSizeMB: MAX_PHOTO_BYTES / 1024 / 1024,
      fileType: "image/jpeg",
      initialQuality: 0.8,
    });
    if (photo.size < MAX_PHOTO_BYTES && photo.type === "image/jpeg") return photo;
  }
  throw new Error("The photo could not be made small enough");
}

/** PNG keeps transparent backgrounds. */
export async function compressLogo(file: File): Promise<string> {
  const logo = await imageCompression(file, {
    ...OFFLINE,
    maxWidthOrHeight: 400,
    maxSizeMB: 0.2,
    fileType: "image/png",
  });
  return imageCompression.getDataUrlFromFile(logo);
}
