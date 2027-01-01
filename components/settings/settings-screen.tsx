"use client";

import { useState } from "react";
import { ChevronRight, Cloud, Palette, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { NumberField, TextField } from "@/components/forms/fields";
import { PageHeader, Section } from "@/components/shell/page-parts";
import { LogoField } from "@/components/settings/logo-field";
import { TradesField } from "@/components/settings/trades-field";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/use-records";
import { formatNaira } from "@/lib/currency";
import { createRecord, updateRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { NEW_DOCUMENT_SETTINGS, type DocumentSettings } from "@/lib/documentStyle";
import { toWhatsAppNumber } from "@/lib/phone";
import { doesSolar, tradeDefaults } from "@/lib/trades";
import type { Profile, SyncFields, Trade } from "@/types/models";

type ProfileForm = Omit<Profile, keyof SyncFields | "rate_updated_at">;

const NEW_PROFILE: ProfileForm = {
  trades: [],
  company_name: "",
  logo_url: null,
  phone: "",
  business_address: "",
  license_number: null,
  usd_to_ngn_rate: 0,
  fx_buffer_percentage: 3,
  ...tradeDefaults([]),
  ...NEW_DOCUMENT_SETTINGS,
};

export function SettingsScreen() {
  const profile = useProfile();
  return (
    <>
      <PageHeader title="Settings" />
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {profile && (
          <SettingsLink
            href="/settings/documents"
            icon={Palette}
            title="Document style"
            detail="Layout, colour, bank details and signature"
          />
        )}
        <SettingsLink
          href="/account"
          icon={Cloud}
          title="Backup and account"
          detail="Keep your records safe if this phone is lost"
        />
      </ul>
      {profile === undefined ? <p>Loading…</p> : <ProfileEditor profile={profile} />}
    </>
  );
}

function ProfileEditor({ profile }: { profile: Profile | null }) {
  const [form, setForm] = useState<ProfileForm>(profile ?? NEW_PROFILE);
  const [showErrors, setShowErrors] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const set = (changes: Partial<ProfileForm>) => {
    setForm((current) => ({ ...current, ...changes }));
    setMessage(null);
  };

  /** Suggested terms follow the trade until the user changes them; saved terms never move. */
  function setTrades(trades: Trade[]) {
    const old = tradeDefaults(form.trades);
    const next = tradeDefaults(trades);
    set({
      trades,
      ...(!profile && {
        quote_validity_hours:
          form.quote_validity_hours === old.quote_validity_hours
            ? next.quote_validity_hours
            : form.quote_validity_hours,
        default_payment_milestones:
          form.default_payment_milestones === old.default_payment_milestones
            ? next.default_payment_milestones
            : form.default_payment_milestones,
      }),
    });
  }

  const solar = doesSolar(form);
  const phone = toWhatsAppNumber(form.phone);
  const errors = {
    trades: form.trades.length > 0 ? null : "Choose at least one trade",
    company: form.company_name.trim() ? null : "Enter your company name",
    phone: phone ? null : "Enter a mobile number, e.g. 0803 123 4567",
    rate: !solar || form.usd_to_ngn_rate > 0 ? null : "Enter today's rate",
  };

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setShowErrors(true);
    if (!phone || errors.trades || errors.company || errors.rate) {
      setMessage("Not saved yet. Fix the fields marked in red.");
      return;
    }
    // Document settings have their own screen, so they are not saved from here.
    const values: Omit<Profile, keyof SyncFields | keyof DocumentSettings> = {
      trades: form.trades,
      company_name: form.company_name.trim(),
      logo_url: form.logo_url,
      phone,
      business_address: form.business_address.trim(),
      license_number: form.license_number?.trim() || null,
      usd_to_ngn_rate: form.usd_to_ngn_rate,
      // Saving this screen confirms the rate, even when it has not moved.
      rate_updated_at: new Date().toISOString(),
      fx_buffer_percentage: form.fx_buffer_percentage,
      quote_validity_hours: form.quote_validity_hours,
      default_payment_milestones: form.default_payment_milestones.trim(),
    };
    try {
      if (profile) await updateRecord(db.profiles, profile.id, values);
      else await createRecord(db.profiles, { ...values, ...NEW_DOCUMENT_SETTINGS });
      setMessage("Saved on this device.");
    } catch {
      setMessage("Could not save. Check that this phone has free space, then try again.");
    }
  }

  return (
    <form onSubmit={save} noValidate>
      <Section title="Your work">
        <TradesField
          value={form.trades}
          onChange={setTrades}
          error={showErrors ? errors.trades : null}
        />
      </Section>
      <Section title={solar ? "Exchange rate and pricing" : "Pricing"}>
        <div className="space-y-6">
          <div>
            <NumberField
              label={solar ? "Naira per US dollar" : "Naira per US dollar (optional)"}
              hint={solar ? undefined : "Only needed if you price some items in dollars"}
              value={form.usd_to_ngn_rate}
              onChange={(usd_to_ngn_rate) => set({ usd_to_ngn_rate })}
            />
            <FormError text={showErrors ? errors.rate : null} />
          </div>
          <NumberField
            label="Safety buffer (%)"
            value={form.fx_buffer_percentage}
            onChange={(fx_buffer_percentage) => set({ fx_buffer_percentage })}
            max={100}
            hint={
              form.usd_to_ngn_rate > 0
                ? `Dollar items are priced at ${formatNaira(
                    form.usd_to_ngn_rate * (1 + form.fx_buffer_percentage / 100),
                  )} per dollar.`
                : undefined
            }
          />
          <NumberField
            label="Quotes stay valid for (hours)"
            value={form.quote_validity_hours}
            onChange={(quote_validity_hours) => set({ quote_validity_hours })}
            min={1}
            max={720}
            integer
          />
          <TextField
            label="Payment milestones"
            value={form.default_payment_milestones}
            onChange={(default_payment_milestones) => set({ default_payment_milestones })}
            multiline
          />
        </div>
      </Section>
      <Section title="Company">
        <div className="space-y-6">
          <LogoField value={form.logo_url} onChange={(logo_url) => set({ logo_url })} />
          <TextField
            label="Company name"
            value={form.company_name}
            onChange={(company_name) => set({ company_name })}
            error={showErrors ? errors.company : null}
            autoComplete="organization"
          />
          <TextField
            label="WhatsApp number"
            type="tel"
            value={form.phone}
            onChange={(value) => set({ phone: value })}
            error={showErrors ? errors.phone : null}
            autoComplete="tel"
          />
          <TextField
            label="Business address"
            value={form.business_address}
            onChange={(business_address) => set({ business_address })}
            autoComplete="street-address"
          />
          <TextField
            label="Licence or registration number (optional)"
            hint={solar ? "e.g. COREN or NEMSA" : undefined}
            value={form.license_number ?? ""}
            onChange={(license_number) => set({ license_number })}
          />
        </div>
      </Section>
      <Button type="submit" size="lg" className="mt-8 w-full">
        Save settings
      </Button>
      <p role="status" className="mt-4 font-semibold">
        {message}
      </p>
    </form>
  );
}

function FormError({ text }: { text: string | null }) {
  return text && <p className="mt-1 text-sm font-semibold text-destructive">{text}</p>;
}

function SettingsLink({
  href,
  icon: Icon,
  title,
  detail,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  detail: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-16 items-center gap-4 px-4 py-3 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
      >
        <Icon aria-hidden className="size-6 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{title}</span>
          <span className="block text-sm text-muted-foreground">{detail}</span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0" />
      </Link>
    </li>
  );
}
