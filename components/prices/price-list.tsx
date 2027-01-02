"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { NumberField, SelectField, TextField } from "@/components/forms/fields";
import { PastRecords } from "@/components/forms/suggestions";
import { PageHeader, Section } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useRecentRecords } from "@/hooks/use-records";
import { CURRENCIES, formatPrice } from "@/lib/currency";
import { findPrice, savePrice, unsavedPrices, type PriceDraft } from "@/lib/db/prices";
import { createRecord, softDeleteRecord, updateRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { includesText } from "@/lib/text";
import type { PriceItem } from "@/types/models";

const SAVE_FAILED = "Could not save. Check that this phone has free space, then try again.";
const KINDS: { value: "material" | "labour"; label: string }[] = [
  { value: "material", label: "Material" },
  { value: "labour", label: "Labour" },
];

export function PriceList() {
  const [query, setQuery] = useState("");
  /** The id of the item being edited, or "new". */
  const [openId, setOpenId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const prices = useRecentRecords(db.price_items);
  const quotes = useRecentRecords(db.quotes);
  if (!prices || !quotes) return <p>Loading…</p>;

  const found = prices
    .filter((p) => p.id === openId || includesText(p.description, query))
    .sort((a, b) => a.description.localeCompare(b.description));
  const past = unsavedPrices(quotes, prices).map((p) => ({
    ...p,
    key: `${p.labour}|${p.description}`,
    title: p.description,
    detail: formatPrice(p),
  }));

  async function addPast(chosen: typeof past) {
    try {
      for (const { description, labour, unit_price, currency } of chosen) {
        await savePrice({ description, labour, unit_price, currency });
      }
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  const close = () => setOpenId(null);
  return (
    <>
      <PageHeader title="Price list">
        <Button type="button" onClick={() => setOpenId("new")}>
          <Plus aria-hidden /> Add price
        </Button>
      </PageHeader>
      {openId === "new" && (
        <div className="mb-6 rounded-2xl border bg-card">
          <PriceForm price={null} prices={prices} onDone={close} />
        </div>
      )}
      {prices.length === 0 && openId !== "new" && (
        <p>No prices yet. Save what you charge for often, then tap it when you make a quote.</p>
      )}
      {prices.length > 0 && (
        <TextField label="Search" value={query} onChange={setQuery} className="mb-6" />
      )}
      {prices.length > 0 && found.length === 0 && <p>Nothing matches “{query}”.</p>}
      {[false, true].map((labour) => {
        const group = found.filter((p) => p.labour === labour);
        if (group.length === 0) return null;
        return (
          <Section key={String(labour)} title={labour ? "Labour" : "Materials"}>
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
              {group.map((price) => (
                <li key={price.id}>
                  {price.id === openId ? (
                    <PriceForm price={price} prices={prices} onDone={close} />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setOpenId(price.id)}
                      className="flex min-h-14 w-full items-center justify-between gap-4 px-4 py-3 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <span className="min-w-0 font-semibold wrap-anywhere">
                        {price.description}
                      </span>
                      <span className="shrink-0 font-bold tabular-nums">{formatPrice(price)}</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        );
      })}
      {past.length > 0 && !query && (
        <Section title="From your past quotes">
          <PastRecords options={past} onAdd={addPast} />
          {failed && (
            <p role="alert" className="mt-2 font-semibold text-destructive">
              {SAVE_FAILED}
            </p>
          )}
        </Section>
      )}
    </>
  );
}

function PriceForm({
  price,
  prices,
  onDone,
}: {
  price: PriceItem | null;
  prices: PriceItem[];
  onDone: () => void;
}) {
  const [draft, setDraft] = useState<PriceDraft>({
    description: price?.description ?? "",
    labour: price?.labour ?? false,
    unit_price: price?.unit_price ?? 0,
    currency: price?.currency ?? "NGN",
  });
  const [problem, setProblem] = useState<string | null>(null);
  const change = (changes: Partial<PriceDraft>) => setDraft((d) => ({ ...d, ...changes }));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const description = draft.description.trim();
    const other = findPrice(
      prices.filter((p) => p.id !== price?.id),
      draft,
    );
    if (!description) return setProblem("Describe the item.");
    if (draft.unit_price <= 0) return setProblem("Enter a price.");
    if (other) return setProblem(`“${other.description}” is already in the list.`);
    try {
      const fields = { ...draft, description };
      if (price) await updateRecord(db.price_items, price.id, fields);
      else await createRecord<PriceItem>(db.price_items, fields);
      onDone();
    } catch {
      setProblem(SAVE_FAILED);
    }
  }

  async function remove() {
    if (!price || !window.confirm(`Remove “${price.description}” from the price list?`)) return;
    try {
      await softDeleteRecord(db.price_items, price.id);
      onDone();
    } catch {
      setProblem(SAVE_FAILED);
    }
  }

  return (
    <form onSubmit={save} noValidate className="space-y-4 p-4">
      <TextField
        label="Item"
        hint="Include the unit, e.g. PVC pipe, per metre"
        value={draft.description}
        onChange={(description) => change({ description })}
      />
      <div className="grid grid-cols-[1fr_6.5rem] gap-3">
        <NumberField
          label="Unit price"
          value={draft.unit_price}
          onChange={(unit_price) => change({ unit_price })}
        />
        <SelectField
          label="Currency"
          value={draft.currency}
          options={CURRENCIES}
          onChange={(currency) => change({ currency })}
        />
      </div>
      <SelectField
        label="Type"
        value={draft.labour ? "labour" : "material"}
        options={KINDS}
        onChange={(kind) => change({ labour: kind === "labour" })}
      />
      {problem && (
        <p role="alert" className="font-semibold text-destructive">
          {problem}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {price && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="mr-auto"
            aria-label={`Remove ${price.description}`}
            onClick={remove}
          >
            <Trash2 aria-hidden />
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Save price</Button>
      </div>
    </form>
  );
}
