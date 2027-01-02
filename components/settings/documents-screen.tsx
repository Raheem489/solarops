"use client";

import { useEffect, useState } from "react";

import { SignaturePad } from "@/components/handovers/signature-pad";
import { DocumentPreview } from "@/components/quotes/document-preview";
import { BankAccountsField, bankAccountProblem } from "@/components/settings/bank-accounts-field";
import { LogoField } from "@/components/settings/logo-field";
import { ProfileNeeded } from "@/components/settings/profile-needed";
import { ActionBar, PageHeader, Section } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/use-records";
import { updateRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { DOCUMENT_COLORS, LAYOUTS, type DocumentSettings } from "@/lib/documentStyle";
import { downloadFile, preparePdf, quotePdfFile } from "@/lib/pdf/deliver";
import { cn } from "@/lib/utils";
import type { Profile, Quote } from "@/types/models";

type Form = DocumentSettings & Pick<Profile, "logo_url">;

export function DocumentsScreen() {
  const profile = useProfile();
  if (profile === undefined) return <p>Loading…</p>;
  return (
    <>
      <PageHeader title="Document style" />
      {profile ? (
        <DocumentsEditor profile={profile} />
      ) : (
        <ProfileNeeded text="Add your company details first." />
      )}
    </>
  );
}

function DocumentsEditor({ profile }: { profile: Profile }) {
  const [form, setForm] = useState<Form>({
    logo_url: profile.logo_url,
    document_layout: profile.document_layout,
    document_color: profile.document_color,
    bank_accounts: profile.bank_accounts,
    signature_data_url: profile.signature_data_url,
  });
  const [changed, setChanged] = useState(false);
  const [signing, setSigning] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [sample] = useState(sampleQuote);

  useEffect(() => {
    preparePdf().catch(() => {}); // retried, and reported, when the sample is requested
  }, []);

  function set(changes: Partial<Form>) {
    setForm((current) => ({ ...current, ...changes }));
    setChanged(true);
    setMessage(null);
  }

  async function save() {
    setShowErrors(true);
    if (form.bank_accounts.some(bankAccountProblem)) {
      setMessage("Not saved. Check your bank details.");
      return;
    }
    try {
      await updateRecord(db.profiles, profile.id, {
        ...form,
        bank_accounts: form.bank_accounts.map((a) => ({
          ...a,
          bank_name: a.bank_name.trim(),
          account_name: a.account_name.trim(),
        })),
      });
      setChanged(false);
      setSigning(false);
      setMessage("Saved.");
    } catch {
      setMessage("Could not save. Check that this phone has free space.");
    }
  }

  async function downloadSample() {
    try {
      downloadFile(await quotePdfFile(sample, { ...profile, ...form }));
    } catch {
      setMessage("Could not make the PDF. Try again.");
    }
  }

  return (
    <>
      <DocumentPreview quote={sample} profile={{ ...profile, ...form }} />
      <Button variant="ghost" className="mt-2 w-full" onClick={downloadSample}>
        Download a sample PDF
      </Button>

      <Choices
        title="Layout"
        name="layout"
        options={LAYOUTS}
        value={form.document_layout}
        onChange={(document_layout) => set({ document_layout })}
      />
      <Choices
        title="Colour"
        name="colour"
        options={DOCUMENT_COLORS}
        value={form.document_color}
        onChange={(document_color) => set({ document_color })}
        swatches
      />
      <Section title="Logo">
        <LogoField value={form.logo_url} onChange={(logo_url) => set({ logo_url })} />
      </Section>
      <Section title="Bank details">
        <p className="mb-4 text-muted-foreground">
          Shown on every quote, so clients know where to pay.
        </p>
        <BankAccountsField
          value={form.bank_accounts}
          onChange={(bank_accounts) => set({ bank_accounts })}
          showErrors={showErrors}
        />
      </Section>
      <Section title="Your signature">
        <p className="mb-4 text-muted-foreground">Added to a quote when you send it.</p>
        {signing ? (
          <SignaturePad
            label="Sign here"
            onChange={(signature_data_url) => set({ signature_data_url })}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-4">
            {form.signature_data_url && (
              // eslint-disable-next-line @next/next/no-img-element -- a local data: URL
              <img
                src={form.signature_data_url}
                alt="Your signature"
                className="w-40 rounded-md border bg-white"
              />
            )}
            <Button type="button" variant="outline" onClick={() => setSigning(true)}>
              {form.signature_data_url ? "Sign again" : "Add signature"}
            </Button>
            {form.signature_data_url && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => set({ signature_data_url: null })}
              >
                Remove
              </Button>
            )}
          </div>
        )}
      </Section>

      <ActionBar>
        <p role="status" className="min-w-0 font-semibold">
          {message ?? (changed ? "Changes not saved yet" : "")}
        </p>
        <Button className="shrink-0" disabled={!changed} onClick={save}>
          Save style
        </Button>
      </ActionBar>
    </>
  );
}

function Choices<T extends string>({
  title,
  name,
  options,
  value,
  onChange,
  swatches = false,
}: {
  title: string;
  name: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  swatches?: boolean;
}) {
  return (
    <Section title={title}>
      <div role="radiogroup" aria-label={title} className="grid grid-cols-3 gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "relative flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-md border bg-card px-2 font-semibold hover:bg-accent has-focus-visible:ring-[3px] has-focus-visible:ring-ring",
              option.value === value && "border-primary ring-1 ring-primary",
            )}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {swatches && (
              <span
                aria-hidden
                className="size-5 shrink-0 rounded-full"
                style={{ background: option.value }}
              />
            )}
            {option.label}
          </label>
        ))}
      </div>
    </Section>
  );
}

/** Never stored; it only shows how a real quote would look. */
function sampleQuote(): Quote {
  const now = new Date();
  const item = { currency: "NGN" as const, category: "other" as const };
  return {
    id: crypto.randomUUID(),
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
    deleted_at: null,
    sync_status: "synced",
    quote_number: "SAMPLE",
    job_type: "general",
    customer_id: null,
    audit_id: null,
    job_description: "Sample job, to show your style",
    site_address: "",
    status: "sent",
    client_name: "Sample Client",
    client_phone: "",
    loads: [],
    autonomy_hours: 0,
    items: [
      { ...item, id: "1", description: "Materials", quantity: 4, unit_price: 15_000 },
      {
        ...item,
        id: "2",
        category: "labour",
        description: "Workmanship",
        quantity: 1,
        unit_price: 40_000,
      },
    ],
    usd_to_ngn_rate: 0,
    fx_buffer_percentage: 0,
    bos_percentage: 0,
    total_ngn: 100_000,
    weekly_fuel_spend_ngn: 0,
    grid_hours_per_day: 0,
    payment_milestones: "70% upfront, 30% on completion",
    sent_at: now.toISOString(),
    valid_until: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    accepted_at: null,
  };
}
