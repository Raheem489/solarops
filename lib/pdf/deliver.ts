import type { PdfFonts } from "@/lib/pdf/document";
import { quoteReference, safeFileName } from "@/lib/text";
import type { Handover, Profile, Quote } from "@/types/models";

type Tools = {
  fonts: PdfFonts;
  buildQuotePdf: typeof import("@/lib/pdf/quote-pdf").buildQuotePdf;
  buildHandoverPdf: typeof import("@/lib/pdf/handover-pdf").buildHandoverPdf;
};

let tools: Promise<Tools> | null = null;

/**
 * Loads the PDF code and fonts, which are kept out of the main bundle. Call it when a screen
 * opens: browsers only allow sharing within a few seconds of the tap.
 */
export function preparePdf(): Promise<Tools> {
  tools ??= Promise.all([
    import("@/lib/pdf/quote-pdf"),
    import("@/lib/pdf/handover-pdf"),
    loadFont("/fonts/plus-jakarta-sans-regular.ttf"),
    loadFont("/fonts/plus-jakarta-sans-bold.ttf"),
  ]).then(
    ([quote, handover, regular, bold]) => ({
      fonts: { regular, bold },
      buildQuotePdf: quote.buildQuotePdf,
      buildHandoverPdf: handover.buildHandoverPdf,
    }),
    (error) => {
      tools = null; // allow another try
      throw error;
    },
  );
  return tools;
}

export async function quotePdfFile(quote: Quote, profile: Profile): Promise<File> {
  const { buildQuotePdf, fonts } = await preparePdf();
  const draft = quote.valid_until ? "" : "Draft ";
  return toFile(
    buildQuotePdf(quote, profile, fonts),
    `${draft}Quote ${quoteReference(quote)} ${quote.client_name}`,
  );
}

export async function handoverPdfFile(handover: Handover, profile: Profile): Promise<File> {
  const { buildHandoverPdf, fonts } = await preparePdf();
  return toFile(
    buildHandoverPdf(handover, profile, fonts),
    `${handover.job_type === "solar" ? "Handover" : "Completion"} certificate ${handover.client_name}`,
  );
}

/** Opens the phone's share sheet (WhatsApp, email…), or downloads where sharing is unavailable. */
export async function shareFile(file: File): Promise<void> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return; // user cancelled
    }
  }
  downloadFile(file);
}

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function toFile(blob: Blob, name: string): File {
  return new File([blob], `${safeFileName(name)}.pdf`, { type: "application/pdf" });
}

async function loadFont(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
