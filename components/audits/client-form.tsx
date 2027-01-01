"use client";

import { useState } from "react";

import { TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { toWhatsAppNumber } from "@/lib/phone";
import type { LoadAudit } from "@/types/models";

type Client = Pick<LoadAudit, "client_name" | "client_phone" | "site_address">;

export function ClientForm({
  initial,
  submitLabel,
  askForWork = false,
  onSubmit,
}: {
  initial?: Client;
  submitLabel: string;
  /** Adds a field for what the job involves. */
  askForWork?: boolean;
  onSubmit: (client: Client, work: string) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.client_name ?? "");
  const [phone, setPhone] = useState(initial?.client_phone ?? "");
  const [address, setAddress] = useState(initial?.site_address ?? "");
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

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setShowErrors(true);
    if (nameError || phoneError) return;
    setSaving(true);
    try {
      await onSubmit(
        {
          client_name: name.trim(),
          client_phone: whatsApp ?? "",
          site_address: address.trim(),
        },
        work.trim(),
      );
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <TextField
        label="Client name"
        value={name}
        onChange={setName}
        error={showErrors ? nameError : null}
      />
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
