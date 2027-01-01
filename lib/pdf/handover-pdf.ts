import { formatNumber } from "@/lib/currency";
import { addMonths, formatDate } from "@/lib/dates";
import { PdfDocument, type PdfFonts } from "@/lib/pdf/document";
import { reference } from "@/lib/text";
import type { Handover, Profile } from "@/types/models";

export function buildHandoverPdf(handover: Handover, profile: Profile, fonts: PdfFonts): Blob {
  const { signed_at, signed_by, signed_terms, signature_data_url } = handover;
  if (!signed_at || !signed_by || !signed_terms || !signature_data_url) {
    throw new Error("A certificate can only be made from a signed handover");
  }
  const pdf = new PdfDocument(fonts, profile);
  const ref = reference("H", handover.id);
  const solar = handover.job_type === "solar";

  pdf.letterhead(
    profile,
    solar ? "Handover and warranty certificate" : "Job completion certificate",
    [
      `Client: ${handover.client_name}`,
      handover.site_address && `Site: ${handover.site_address}`,
      `Certificate ${ref}, ${formatDate(signed_at)}`,
    ],
  );
  if (handover.workmanship_warranty_months > 0) {
    pdf.notice(
      `Workmanship warranty: ${handover.workmanship_warranty_months} months, until ${formatDate(
        addMonths(signed_at, handover.workmanship_warranty_months),
      )}.`,
    );
  }

  if (handover.job_description.trim()) {
    pdf.heading("Work done");
    pdf.text(handover.job_description.trim());
  }

  if (handover.equipment.length > 0) {
    pdf.heading("Installed equipment");
    pdf.table(
      ["Item", "Qty", "Serial numbers", "Supplier"],
      handover.equipment.map((e) => [
        e.description,
        String(e.serial_numbers.length),
        e.serial_numbers
          .map((s) => s.trim())
          .filter(Boolean)
          .join("\n") || "Not recorded",
        e.supplier_name.trim() || "Not recorded",
      ]),
      { numeric: [1], widths: { 1: 14, 2: 55, 3: 45 } },
    );
  }

  if (solar) {
    pdf.heading("Approved appliances");
    pdf.table(
      ["Appliance", "Qty", "Watts each"],
      handover.approved_loads.map((load) => [
        load.name,
        formatNumber(load.quantity),
        `${formatNumber(load.running_watts)} W`,
      ]),
      { numeric: [1, 2], widths: { 1: 20, 2: 35 } },
    );
  }

  // Keeps the signature on the same page as the terms it accepts.
  pdf.reserve(110);
  pdf.heading(solar ? "Overload protection and warranty terms" : "Completion and warranty terms");
  signed_terms.forEach((term, index) => pdf.text(`${index + 1}. ${term}`));

  pdf.heading("Client acceptance");
  pdf.text("I have read and accept the terms above.");
  pdf.signature(signature_data_url, `${signed_by}, ${formatDate(signed_at)}`);

  return pdf.finish(`${profile.company_name}, certificate ${ref}`);
}
