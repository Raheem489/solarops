"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { TextField } from "@/components/forms/fields";
import { QuoteRows } from "@/components/quotes/quote-list";
import { PageHeader, Section } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useRecentRecords, useRecord } from "@/hooks/use-records";
import { isCustomersQuote, sameCustomer } from "@/lib/db/customers";
import { createRecord, softDeleteRecord, updateRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { localPhone, toWhatsAppNumber } from "@/lib/phone";
import type { Customer } from "@/types/models";

export function CustomerScreen() {
  const id = useSearchParams().get("id");
  if (id) return <ExistingCustomer key={id} id={id} />;
  return (
    <>
      <PageHeader title="New customer" />
      <CustomerForm customer={null} />
    </>
  );
}

function ExistingCustomer({ id }: { id: string }) {
  const router = useRouter();
  const customer = useRecord(db.customers, id);
  const quotes = useRecentRecords(db.quotes);
  if (customer === undefined || !quotes) return <p>Loading…</p>;
  if (customer === null) return <p>This customer is not on this device.</p>;

  async function remove() {
    if (!window.confirm(`Delete ${customer!.name}? Their quotes and jobs stay.`)) return;
    await softDeleteRecord(db.customers, id);
    router.push("/customers");
  }

  return (
    <>
      <PageHeader title={customer.name} />
      <Button asChild size="lg" className="w-full">
        <Link href={`/quotes/edit?customer=${id}`}>
          <Plus aria-hidden /> New quote
        </Link>
      </Button>
      <Section title="Quotes">
        <QuoteRows quotes={quotes.filter((q) => isCustomersQuote(customer, q))} />
      </Section>
      <Section title="Details">
        <CustomerForm customer={customer} />
      </Section>
      <Button variant="outline" className="mt-4 w-full text-destructive" onClick={remove}>
        Delete customer
      </Button>
    </>
  );
}

function CustomerForm({ customer }: { customer: Customer | null }) {
  const router = useRouter();
  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(localPhone(customer?.phone ?? ""));
  const [address, setAddress] = useState(customer?.address ?? "");
  const [showErrors, setShowErrors] = useState(false);
  const [message, setMessage] = useState<{ text: string; problem: boolean } | null>(null);

  const whatsApp = toWhatsAppNumber(phone);
  const nameError = name.trim() ? null : "Enter the customer's name";
  const phoneError =
    phone.trim() && !whatsApp
      ? "Enter a mobile number, e.g. 0803 123 4567, or leave it blank"
      : null;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setShowErrors(true);
    setMessage(null);
    if (nameError || phoneError) return;
    const draft = { name: name.trim(), phone: whatsApp ?? "", address: address.trim() };
    try {
      const other = await db.customers
        .filter((c) => !c.deleted_at && c.id !== customer?.id && sameCustomer(c, draft))
        .first();
      if (other) {
        setMessage({
          text: draft.phone
            ? `${other.name} already has this number.`
            : `${other.name} is already saved. Add a phone number to tell them apart.`,
          problem: true,
        });
      } else if (customer) {
        await updateRecord(db.customers, customer.id, draft);
        setMessage({ text: "Saved. Quotes already made keep the old details.", problem: false });
      } else {
        await createRecord<Customer>(db.customers, draft);
        router.push("/customers");
      }
    } catch {
      setMessage({
        text: "Could not save. Check that this phone has free space, then try again.",
        problem: true,
      });
    }
  }

  return (
    <form onSubmit={save} noValidate className="space-y-6">
      <TextField
        label="Name"
        value={name}
        onChange={setName}
        error={showErrors ? nameError : null}
      />
      <TextField
        label="WhatsApp number (optional)"
        type="tel"
        value={phone}
        onChange={setPhone}
        error={showErrors ? phoneError : null}
      />
      <TextField label="Address (optional)" value={address} onChange={setAddress} />
      {message && (
        <p
          role={message.problem ? "alert" : "status"}
          className={message.problem ? "font-semibold text-destructive" : undefined}
        >
          {message.text}
        </p>
      )}
      <Button type="submit" size="lg" variant={customer ? "outline" : "default"} className="w-full">
        Save customer
      </Button>
    </form>
  );
}
