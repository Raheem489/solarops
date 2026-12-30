"use client";

import { Plus, Trash2 } from "lucide-react";

import { NumberField, SelectField, TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { formatNaira } from "@/lib/currency";
import type { updateDraftQuote } from "@/lib/db/quotes";
import { lineTotal } from "@/lib/quoteMath";
import type { BomItem, Quote } from "@/types/models";

const CURRENCIES: { value: BomItem["currency"]; label: string }[] = [
  { value: "USD", label: "$ USD" },
  { value: "NGN", label: "₦ NGN" },
];

export function BomEditor({
  quote,
  effectiveRate,
  update,
}: {
  quote: Quote;
  effectiveRate: number;
  update: (change: Parameters<typeof updateDraftQuote>[1]) => void;
}) {
  function change(id: string, changes: Partial<BomItem>) {
    update((q) => ({ items: q.items.map((i) => (i.id === id ? { ...i, ...changes } : i)) }));
  }

  function add() {
    const item: BomItem = {
      id: crypto.randomUUID(),
      category: "other",
      description: "",
      quantity: 1,
      unit_price: 0,
      currency: "NGN",
    };
    update((q) => ({ items: [...q.items, item] }));
  }

  return (
    <>
      <ul className="space-y-4">
        {quote.items.map((item) => (
          <li key={item.id} className="rounded-lg border p-4">
            <TextField
              label="Item"
              value={item.description}
              onChange={(description) => change(item.id, { description })}
            />
            <div className="mt-4 grid grid-cols-[4.5rem_1fr_6.5rem] gap-3">
              <NumberField
                label="Qty"
                value={item.quantity}
                min={1}
                max={10000}
                integer
                onChange={(quantity) => change(item.id, { quantity })}
              />
              <NumberField
                label="Unit price"
                value={item.unit_price}
                onChange={(unit_price) => change(item.id, { unit_price })}
              />
              <SelectField
                label="Currency"
                value={item.currency}
                options={CURRENCIES}
                onChange={(currency) => change(item.id, { currency })}
              />
            </div>
            <div className="mt-2 flex items-center justify-between gap-4">
              <p className="font-bold tabular-nums">{formatNaira(lineTotal(item, effectiveRate))}</p>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove ${item.description || "item"}`}
                onClick={() => update((q) => ({ items: q.items.filter((i) => i.id !== item.id) }))}
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" className="mt-4 w-full" onClick={add}>
        <Plus aria-hidden /> Add item
      </Button>
    </>
  );
}
