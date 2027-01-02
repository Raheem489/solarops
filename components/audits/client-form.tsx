"use client";

import { useState } from "react";

import { TextField } from "@/components/forms/fields";
import { Suggestions } from "@/components/forms/suggestions";
import { Button } from "@/components/ui/button";
import { useRecentRecords } from "@/hooks/use-records";
import { matchesCustomer, rememberCustomer } from "@/lib/db/customers";
import { db } from "@/lib/db/schema";
import { localPhone, toWhatsAppNumber } from "@/lib/phone";
import type { Customer, LoadAudit } from "@/types/models";

type Client = Pick<LoadAudit, "client_name" | "client_phone" | "site_address" | "customer_id">;

/** Starts a job, saving a new client as a customer, or edits the client of an existing one. */
export function ClientForm({
  initial,
  customer = null,
  submitLabel,
  askForWork = false,
  onSubmit,
}: {
  /** The saved job being edited. */
  initial?: Client;
  /** Fills in a new job. */
  customer?: Customer | null;
  submitLabel: string;
  /** Adds a field for what the job involves. */
  askForWork?: boolean;
  onSubmit: (client: Client, work: string) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.client_name ?? customer?.name ?? "");
  const [phone, setPhone] = useState(localPhone(initial?.client_phone ?? customer?.phone ?? ""));
  const [address, setAddress] = useState(initial?.site_address ?? customer?.address ?? "");
  const [chosenId, setChosenId] = useState(customer?.id ?? null);
  const customers = useRecentRecords(db.customers);
  const [work, setWork] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const whatsApp = toWhatsAppNumber(phone);
  const nameError = name.trim() ? null : "Enter the client's name";
  const phoneError =
    phone.trim() && !whatsApp
      ? "Enter a mobile number, e.g. 0803 123 4567, or leave it blank"
      : null;

  const suggestions =
    initial || chosenId ? [] : (customers ?? []).filter((c) => matchesCustomer(c, name));

  function choose(c: Customer) {
    setChosenId(c.id);
    setName(c.name);
    setPhone(localPhone(c.phone));
    setAddress(c.address);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setShowErrors(true);
    if (nameError || phoneError) return;
    setSaving(true);
    try {
      const client = {
        client_name: name.trim(),
        client_phone: whatsApp ?? "",
        site_address: address.trim(),
      };
      const customer_id = initial ? initial.customer_id : await rememberCustomer(client, chosenId);
      await onSubmit({ ...client, customer_id }, work.trim());
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div>
        <TextField
          label="Client name"
          value={name}
          onChange={(text) => {
            setName(text);
            setChosenId(null); // a different name may be a different person
          }}
          error={showErrors ? nameError : null}
        />
        <Suggestions
          label="Your customers"
          options={suggestions.map((c) => ({
            key: c.id,
            title: c.name,
            detail: localPhone(c.phone),
            customer: c,
          }))}
          onChoose={(option) => choose(option.customer)}
        />
      </div>
      <TextField
        label="Client WhatsApp number (optional)"
        type="tel"
        value={phone}
        onChange={setPhone}
        error={showErrors ? phoneError : null}
      />
      <TextField label="Site address (optional)" value={address} onChange={setAddress} />
      {askForWork && (
        <TextField label="Work to be done" value={work} onChange={setWork} multiline />
      )}
      {failed && (
        <p role="alert" className="font-semibold text-destructive">
          Could not save. Check that this phone has free space, then try again.
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={saving}>
        {submitLabel}
      </Button>
    </form>
  );
}
