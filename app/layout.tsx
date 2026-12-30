import type { Metadata, Viewport } from "next";
// Bundled rather than fetched from Google, so builds and rooftops need no network.
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";

export const metadata: Metadata = {
  title: "SolarOps NG",
  description: "Offline-first load sizing, quoting and handover for Nigerian solar installers.",
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-NG" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
