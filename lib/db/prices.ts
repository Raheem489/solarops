import { newestFirst } from "@/lib/db/customers";
import { createRecord, updateRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { sameText } from "@/lib/text";
import type { BomItem, PriceItem, Quote, SyncFields } from "@/types/models";

export type PriceDraft = Omit<PriceItem, keyof SyncFields>;

export function toPrice(item: BomItem): PriceDraft {
  return {
    description: item.description.trim(),
    labour: item.category === "labour",
    unit_price: item.unit_price,
    currency: item.currency,
  };
}

/** Materials and labour are separate lists, so the same words can be in both. */
export function findPrice<T extends PriceDraft>(
  prices: T[],
  wanted: Pick<PriceDraft, "description" | "labour">,
): T | undefined {
  return prices.find(
    (p) => p.labour === wanted.labour && sameText(p.description, wanted.description),
  );
}

/** Adds an item, or changes its price when it is already in the list. */
export function savePrice(draft: PriceDraft): Promise<void> {
  return db.transaction("rw", db.price_items, async () => {
    const saved = await db.price_items.filter((p) => !p.deleted_at).toArray();
    const known = findPrice(saved, draft);
    if (known) {
      const { unit_price, currency } = draft;
      await updateRecord(db.price_items, known.id, { unit_price, currency });
    } else {
      await createRecord<PriceItem>(db.price_items, draft);
    }
  });
}

/** Priced items from past quotes that are not in the list yet, at their latest price. */
export function unsavedPrices(quotes: Quote[], prices: PriceItem[]): PriceDraft[] {
  const found: PriceDraft[] = [];
  for (const item of newestFirst(quotes).flatMap((q) => q.items)) {
    const draft = toPrice(item);
    if (!draft.description || draft.unit_price <= 0) continue;
    if (!findPrice<PriceDraft>([...prices, ...found], draft)) found.push(draft);
  }
  return found;
}
