"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import Link from "next/link";

import { TextField } from "@/components/forms/fields";
import { PastRecords } from "@/components/forms/suggestions";
import { ListLink, PageHeader, Section } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useRecentRecords } from "@/hooks/use-records";
import { matchesCustomer, rememberCustomer, unsavedCustomers } from "@/lib/db/customers";
import { db } from "@/lib/db/schema";
import { localPhone } from "@/lib/phone";

export function CustomerList() {
  const [query, setQuery] = useState("");
  const [failed, setFailed] = useState(false);
  const customers = useRecentRecords(db.customers);
  const quotes = useRecentRecords(db.quotes);
  if (!customers || !quotes) return <p>Loading…</p>;

  const found = customers
    .filter((c) => matchesCustomer(c, query))
    .sort((a, b) => a.name.localeCompare(b.name));
  const past = unsavedCustomers(quotes, customers).map((c) => ({
    ...c,
    key: `${c.name}|${c.phone}`,
    title: c.name,
    detail: localPhone(c.phone),
  }));

  async function addPast(chosen: typeof past) {
    try {
      for (const { name, phone, address } of chosen) {
        await rememberCustomer(
          { client_name: name, client_phone: phone, site_address: address },
          null,
        );
      }
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <PageHeader title="Customers">
        <Button asChild>
          <Link href="/customers/edit">
            <Plus aria-hidden /> Add customer
          </Link>
        </Button>
      </PageHeader>
      {customers.length === 0 && (
        <p>No customers yet. Each client you make a quote for is saved here.</p>
      )}
      {customers.length > 0 && (
        <>
          <TextField
            label="Search"
            hint="Name or phone number"
            value={query}
            onChange={setQuery}
            className="mb-6"
          />
          {found.length === 0 && <p>Nothing matches “{query}”.</p>}
          {found.length > 0 && (
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
              {found.map((c) => (
                <ListLink
                  key={c.id}
                  href={`/customers/edit?id=${c.id}`}
                  title={c.name}
                  detail={localPhone(c.phone) || "No phone number"}
                />
              ))}
            </ul>
          )}
        </>
      )}
      {past.length > 0 && !query && (
        <Section title="From your past quotes">
          <PastRecords options={past} onAdd={addPast} />
          {failed && (
            <p role="alert" className="mt-2 font-semibold text-destructive">
              Could not save. Check that this phone has free space, then try again.
            </p>
          )}
        </Section>
      )}
    </>
  );
}
