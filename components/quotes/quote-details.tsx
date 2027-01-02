"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";

import { TextField } from "@/components/forms/fields";
import { Notice } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useRecord } from "@/hooks/use-records";
import type { updateDraftQuote } from "@/lib/db/quotes";
import { updateRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { localPhone, toWhatsAppNumber } from "@/lib/phone";
import type { Quote } from "@/types/models";

/** Step 1 of a saved draft. Every change is saved as it is made. */
export function QuoteDetails({
  quote,
  update,
}: {
  quote: Quote;
  update: (change: Parameters<typeof updateDraftQuote>[1]) => void;
}) {
  const [phone, setPhone] = useState(localPhone(quote.client_phone));
  const phoneWrong = phone.trim() !== "" && !toWhatsAppNumber(phone);
  const customer = useRecord(db.customers, quote.customer_id ?? "");
  const name = quote.client_name.trim();
  const outdated =
    customer &&
    name &&
    !phoneWrong &&
    (customer.name !== name ||
      (quote.client_phone !== "" && customer.phone !== quote.client_phone));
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
      {outdated && (
        <Notice>
          <p className="mb-3">
            Your saved customer is {[customer.name, localPhone(customer.phone)].join(" ").trim()}.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const phone = quote.client_phone || customer.phone;
              // If this fails, the notice stays, so it can be tapped again.
              updateRecord(db.customers, customer.id, { name, phone }).catch(() => {});
            }}
          >
            Update saved customer
          </Button>
        </Notice>
      )}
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
