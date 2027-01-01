"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";

import { TextField } from "@/components/forms/fields";
import type { updateDraftQuote } from "@/lib/db/quotes";
import { db } from "@/lib/db/schema";
import { toWhatsAppNumber } from "@/lib/phone";
import type { Quote } from "@/types/models";

/** Step 1 of a saved draft. Every change is saved as it is made. */
export function QuoteDetails({
  quote,
  update,
}: {
  quote: Quote;
  update: (change: Parameters<typeof updateDraftQuote>[1]) => void;
}) {
  const [phone, setPhone] = useState(quote.client_phone);
  const phoneWrong = phone.trim() !== "" && !toWhatsAppNumber(phone);
  const numberTaken = useLiveQuery(
    () =>
      db.quotes
        .filter(
          (q) =>
            q.id !== quote.id &&
            !q.deleted_at &&
            q.quote_number !== "" &&
            q.quote_number === quote.quote_number,
        )
        .count(),
    [quote.id, quote.quote_number],
  );

  return (
    <div className="space-y-6">
      <TextField
        label="Client name"
        value={quote.client_name}
        onChange={(client_name) => update(() => ({ client_name }))}
      />
      <TextField
        label="Client WhatsApp number (optional)"
        type="tel"
        value={phone}
        onChange={(text) => {
          setPhone(text);
          const number = toWhatsAppNumber(text);
          // An unfinished number is never saved over a good one.
          if (number || !text.trim()) update(() => ({ client_phone: number ?? "" }));
        }}
        error={phoneWrong ? "Not saved yet. Enter a mobile number, e.g. 0803 123 4567" : undefined}
      />
      <TextField
        label="Site address (optional)"
        value={quote.site_address}
        onChange={(site_address) => update(() => ({ site_address }))}
      />
      {quote.job_type === "general" && (
        <TextField
          label="Work to be done"
          value={quote.job_description}
          onChange={(job_description) => update(() => ({ job_description }))}
          multiline
        />
      )}
      <TextField
        label="Quote number"
        hint="The next quote continues from this one"
        value={quote.quote_number}
        onChange={(quote_number) => update(() => ({ quote_number }))}
        error={numberTaken ? "Another quote already has this number" : undefined}
      />
    </div>
  );
}
