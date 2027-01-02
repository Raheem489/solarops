"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { NumberField, SelectField, TextField } from "@/components/forms/fields";
import { Suggestions } from "@/components/forms/suggestions";
import { Button } from "@/components/ui/button";
import { useRecentRecords } from "@/hooks/use-records";
import { CURRENCIES, formatNaira, formatNumber, formatPrice } from "@/lib/currency";
import { findPrice, savePrice, toPrice } from "@/lib/db/prices";
import type { updateDraftQuote } from "@/lib/db/quotes";
import { db } from "@/lib/db/schema";
import { lineTotal } from "@/lib/quoteMath";
import { includesText } from "@/lib/text";
import { cn } from "@/lib/utils";
import type { BomItem, PriceItem, Quote } from "@/types/models";

/** Edits either the labour lines or everything else. Tapping a line opens it. */
export function BomEditor({
  quote,
  labour = false,
  effectiveRate,
  update,
}: {
  quote: Quote;
  labour?: boolean;
  effectiveRate: number;
  update: (change: Parameters<typeof updateDraftQuote>[1]) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const prices = useRecentRecords(db.price_items) ?? [];

  function change(id: string, changes: Partial<BomItem>) {
    update((q) => ({ items: q.items.map((i) => (i.id === id ? { ...i, ...changes } : i)) }));
  }

  function add() {
    const item: BomItem = {
      id: crypto.randomUUID(),
      category: labour ? "labour" : "other",
      description: "",
      quantity: 1,
      unit_price: 0,
      currency: "NGN",
    };
    update((q) => ({ items: [...q.items, item] }));
    setOpenId(item.id);
  }

  const items = quote.items.filter((item) => (item.category === "labour") === labour);

  return (
    <>
      {items.length > 0 && (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {items.map((item) => (
            <li key={item.id}>
              {item.id === openId ? (
                <div className="bg-background p-4">
                  <TextField
                    label={labour ? "Labour" : "Item"}
                    hint={labour ? "e.g. Tiling, per square metre" : undefined}
                    value={item.description}
                    onChange={(description) => change(item.id, { description })}
                  />
                  {!findPrice(prices, toPrice(item)) && (
                    <Suggestions
                      label="Your price list"
                      options={prices
                        .filter(
                          (p) =>
                            p.labour === labour && includesText(p.description, item.description),
                        )
                        .map((p) => ({
                          key: p.id,
                          title: p.description,
                          detail: formatPrice(p),
                          price: p,
                        }))}
                      onChoose={({ price: { description, unit_price, currency } }) =>
                        change(item.id, { description, unit_price, currency })
                      }
                    />
                  )}
                  <div className="mt-4 grid grid-cols-[4.5rem_1fr_6.5rem] gap-3">
                    <NumberField
                      label="Qty"
                      value={item.quantity}
                      min={wholeUnits(item) ? 1 : 0.01}
                      max={10000}
                      integer={wholeUnits(item)}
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
                  <div className="mt-4 flex items-center justify-between gap-4">
                    <p className="font-bold tabular-nums">
                      {formatNaira(lineTotal(item, effectiveRate))}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${item.description || "item"}`}
                        onClick={() =>
                          update((q) => ({ items: q.items.filter((i) => i.id !== item.id) }))
                        }
                      >
                        <Trash2 aria-hidden />
                      </Button>
                      <Button type="button" variant="outline" onClick={() => setOpenId(null)}>
                        Done
                      </Button>
                    </div>
                  </div>
                  <SavedPrice
                    item={item}
                    prices={prices}
                    onUse={({ unit_price, currency }) => change(item.id, { unit_price, currency })}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setOpenId(item.id)}
                  className="flex min-h-16 w-full items-center justify-between gap-4 px-4 py-3 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold wrap-anywhere">
                      {item.description || "Describe this item"}
                    </span>
                    <span className="block text-sm text-muted-foreground tabular-nums">
                      {formatNumber(item.quantity, 2)} × {formatPrice(item)}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 font-bold tabular-nums",
                      item.unit_price <= 0 && "text-destructive",
                    )}
                  >
                    {item.unit_price > 0
                      ? formatNaira(lineTotal(item, effectiveRate))
                      : "Add price"}
                  </span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        variant="outline"
        className={items.length > 0 ? "mt-4 w-full" : "w-full"}
        onClick={add}
      >
        <Plus aria-hidden /> {labour ? "Add labour" : "Add item"}
      </Button>
    </>
  );
}

/** Keeps an item's price for other quotes, or brings in the one already kept. */
function SavedPrice({
  item,
  prices,
  onUse,
}: {
  item: BomItem;
  prices: PriceItem[];
  onUse: (price: PriceItem) => void;
}) {
  const [failed, setFailed] = useState(false);
  if (!item.description.trim()) return null;

  const draft = toPrice(item);
  const saved = findPrice(prices, draft);
  const priced = item.unit_price > 0;
  const same = saved && saved.unit_price === item.unit_price && saved.currency === item.currency;
  if (same) return <p className="mt-3 text-sm text-muted-foreground">In your price list</p>;
  if (!saved && !priced) return null;

  return (
    <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
      {saved && (
        <Button type="button" variant="outline" onClick={() => onUse(saved)}>
          Use saved price, {formatPrice(saved)}
        </Button>
      )}
      {priced && (
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            savePrice(draft).then(
              () => setFailed(false),
              () => setFailed(true),
            )
          }
        >
          {saved ? "Update price list" : "Save to price list"}
        </Button>
      )}
      {failed && (
        <p role="alert" className="w-full text-sm font-semibold text-destructive">
          Could not save. Check that this phone has free space.
        </p>
      )}
    </div>
  );
}

/** Sized solar equipment gets one serial number per unit, so it cannot be a fraction. */
function wholeUnits(item: BomItem): boolean {
  return item.category !== "other" && item.category !== "labour";
}
