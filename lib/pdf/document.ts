import { jsPDF } from "jspdf";
import { autoTable, type UserOptions } from "jspdf-autotable";

import { plainLetter } from "@/lib/text";
import type { Profile } from "@/types/models";

const FONT = "Plus Jakarta Sans";
const MARGIN = 16;
const ACCENT = "#92400e";
const INK = "#0a0a0a";
const MUTED = "#404040";
const RULE = "#a3a3a3";

/** Base64 TrueType files. The built-in PDF fonts have no naira sign or dotted letters. */
export interface PdfFonts {
  regular: string;
  bold: string;
}

interface TextOptions {
  size?: number;
  bold?: boolean;
  color?: string;
  gap?: number;
}

/** An A4 document that is written from top to bottom and adds pages as needed. */
export class PdfDocument {
  readonly doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  private readonly width = this.doc.internal.pageSize.getWidth();
  private readonly height = this.doc.internal.pageSize.getHeight();
  private y = MARGIN;

  constructor(fonts: PdfFonts) {
    this.doc.addFileToVFS("regular.ttf", fonts.regular);
    this.doc.addFont("regular.ttf", FONT, "normal");
    this.doc.addFileToVFS("bold.ttf", fonts.bold);
    this.doc.addFont("bold.ttf", FONT, "bold");
    this.doc.setFont(FONT, "normal");
  }

  letterhead(profile: Profile, title: string, details: string[]): void {
    let textLeft = MARGIN;
    if (profile.logo_url) {
      const { width, height } = this.doc.getImageProperties(profile.logo_url);
      const scale = Math.min(40 / width, 20 / height);
      this.doc.addImage(profile.logo_url, MARGIN, this.y, width * scale, height * scale);
      textLeft += width * scale + 5;
    }
    const top = this.y;
    this.text(profile.company_name, { size: 15, bold: true, gap: 1 }, textLeft);
    const contact = [
      profile.business_address,
      `WhatsApp: +${profile.phone}`,
      profile.license_number && `Licence: ${profile.license_number}`,
    ].filter((line): line is string => Boolean(line));
    this.text(contact.join("\n"), { size: 9, color: MUTED }, textLeft);
    this.y = Math.max(this.y, top + (profile.logo_url ? 23 : 0));

    this.doc.setDrawColor(ACCENT).setLineWidth(0.8);
    this.doc.line(MARGIN, this.y, this.width - MARGIN, this.y);
    this.y += 7;
    this.text(title, { size: 19, bold: true, gap: 1 });
    this.text(details.filter(Boolean).join("\n"), { color: MUTED, gap: 5 });
  }

  heading(text: string): void {
    this.reserve(22); // never leave a heading alone at the foot of a page
    this.y += 2;
    this.text(text, { size: 12.5, bold: true, color: ACCENT, gap: 1.5 });
  }

  text(value: string, options: TextOptions = {}, left = MARGIN): void {
    const { size = 10, bold = false, color = INK, gap = 3 } = options;
    this.doc.setFont(FONT, bold ? "bold" : "normal").setFontSize(size).setTextColor(color);
    const lineHeight = size * 0.3528 * 1.4;
    const lines = this.doc.splitTextToSize(
      this.printable(value),
      this.width - MARGIN - left,
    ) as string[];
    for (const line of lines) {
      this.reserve(lineHeight);
      this.doc.text(line, left, this.y, { baseline: "top" });
      this.y += lineHeight;
    }
    this.y += gap;
  }

  /** A ruled box for text the client must not miss. */
  notice(value: string): void {
    const size = 10;
    this.doc.setFont(FONT, "bold").setFontSize(size);
    const lineHeight = size * 0.3528 * 1.4;
    const lines = this.doc.splitTextToSize(
      this.printable(value),
      this.width - 2 * MARGIN - 8,
    ) as string[];
    const boxHeight = lines.length * lineHeight + 6;
    this.reserve(boxHeight);
    this.doc.setDrawColor(ACCENT).setLineWidth(0.5);
    this.doc.rect(MARGIN, this.y, this.width - 2 * MARGIN, boxHeight);
    this.doc.setTextColor(ACCENT);
    lines.forEach((line, index) =>
      this.doc.text(line, MARGIN + 4, this.y + 3.3 + index * lineHeight, { baseline: "top" }),
    );
    this.y += boxHeight + 4;
  }

  /** `numeric` lists the right-aligned columns. */
  table(
    head: string[],
    body: string[][],
    options: { foot?: string[][]; numeric?: number[]; widths?: Record<number, number> } = {},
  ): void {
    const { foot, numeric = [], widths = {} } = options;
    const columnStyles: UserOptions["columnStyles"] = {};
    head.forEach((_, index) => {
      columnStyles[index] = {
        halign: numeric.includes(index) ? "right" : "left",
        ...(widths[index] ? { cellWidth: widths[index] } : {}),
      };
    });
    const clean = (rows: string[][]) => rows.map((row) => row.map((cell) => this.printable(cell)));
    autoTable(this.doc, {
      startY: this.y,
      margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: MARGIN + 6 },
      head: [head],
      body: clean(body),
      foot: foot && clean(foot),
      showFoot: "lastPage",
      rowPageBreak: "avoid",
      theme: "plain",
      styles: {
        font: FONT,
        fontSize: 9.5,
        textColor: INK,
        cellPadding: 2,
        lineColor: RULE,
        lineWidth: { bottom: 0.2 },
      },
      headStyles: { fontStyle: "bold", fillColor: "#f5f5f5" },
      footStyles: { fontStyle: "bold" },
      columnStyles,
      didParseCell: ({ cell, column, section }) => {
        if (section !== "body" && numeric.includes(column.index)) cell.styles.halign = "right";
      },
    });
    const { lastAutoTable } = this.doc as jsPDF & { lastAutoTable: { finalY: number } };
    this.y = lastAutoTable.finalY + 5;
  }

  signature(dataUrl: string, caption: string): void {
    const width = 70;
    const { width: w, height: h } = this.doc.getImageProperties(dataUrl);
    const height = (width * h) / w;
    this.reserve(height + 14);
    this.doc.addImage(dataUrl, MARGIN, this.y, width, height);
    this.y += height;
    this.doc.setDrawColor(INK).setLineWidth(0.3);
    this.doc.line(MARGIN, this.y, MARGIN + width, this.y);
    this.y += 2;
    this.text(caption);
  }

  /** Adds page footers and returns the file. Call once, last. */
  finish(footer: string): Blob {
    const pages = this.doc.getNumberOfPages();
    for (let page = 1; page <= pages; page++) {
      this.doc.setPage(page).setFont(FONT, "normal").setFontSize(8).setTextColor(MUTED);
      this.doc.text(this.printable(footer), MARGIN, this.height - 10);
      this.doc.text(`Page ${page} of ${pages}`, this.width - MARGIN, this.height - 10, {
        align: "right",
      });
    }
    return this.doc.output("blob");
  }

  /** Starts a new page when less than `space` mm is left above the footer. */
  reserve(space: number): void {
    if (this.y + space <= this.height - MARGIN - 6) return;
    this.doc.addPage();
    this.y = MARGIN;
  }

  /** Swaps letters the font lacks (e.g. Hausa ɓ) for plain ones, and drops emoji. */
  private printable(text: string): string {
    const { characterToGlyph } = this.doc.getFont().metadata as {
      characterToGlyph: (code: number) => number;
    };
    const metadata = this.doc.getFont().metadata;
    const has = (char: string) =>
      char === "\n" || Boolean(characterToGlyph.call(metadata, char.codePointAt(0)!));
    return Array.from(text.normalize("NFC"), (char) => {
      if (has(char)) return char;
      const plain = plainLetter(char);
      return has(plain) ? plain : "";
    }).join("");
  }
}

/** Short code printed on documents so that a client and installer can name the same record. */
export function reference(prefix: string, id: string): string {
  return `${prefix}-${id.slice(0, 8).toUpperCase()}`;
}
