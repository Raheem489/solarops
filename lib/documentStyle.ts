import type { DocumentLayout, Profile } from "@/types/models";

export const LAYOUTS: { value: DocumentLayout; label: string }[] = [
  { value: "bold", label: "Bold" },
  { value: "classic", label: "Classic" },
  { value: "simple", label: "Simple" },
];

/** All dark enough for white text on them, and for coloured text on white paper. */
export const DOCUMENT_COLORS: { value: string; label: string }[] = [
  { value: "#92400e", label: "Brown" },
  { value: "#14532d", label: "Green" },
  { value: "#1e3a8a", label: "Blue" },
  { value: "#7f1d1d", label: "Red" },
  { value: "#581c87", label: "Purple" },
  { value: "#171717", label: "Black" },
];

export type DocumentSettings = Pick<
  Profile,
  "document_layout" | "document_color" | "bank_accounts" | "signature_data_url"
>;

/** For new profiles. Older ones keep the classic layout their clients already know. */
export const NEW_DOCUMENT_SETTINGS: DocumentSettings = {
  document_layout: "bold",
  document_color: "#92400e",
  bank_accounts: [],
  signature_data_url: null,
};
