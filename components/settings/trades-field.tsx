import { cn } from "@/lib/utils";
import { TRADES } from "@/lib/trades";
import type { Trade } from "@/types/models";

export function TradesField({
  value,
  onChange,
  error,
}: {
  value: Trade[];
  onChange: (trades: Trade[]) => void;
  error: string | null;
}) {
  return (
    <fieldset aria-describedby={error ? "trades-error" : undefined}>
      <legend className="mb-2 font-semibold">Choose everything you do</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {TRADES.map((trade) => {
          const checked = value.includes(trade.value);
          return (
            <label
              key={trade.value}
              className={cn(
                "flex min-h-12 items-center gap-3 rounded-md border bg-card px-4 font-semibold hover:bg-accent has-focus-visible:ring-[3px] has-focus-visible:ring-ring",
                checked && "border-primary bg-muted",
              )}
            >
              <input
                type="checkbox"
                className="size-5 accent-primary outline-none"
                checked={checked}
                onChange={() =>
                  onChange(
                    checked ? value.filter((t) => t !== trade.value) : [...value, trade.value],
                  )
                }
              />
              {trade.label}
            </label>
          );
        })}
      </div>
      {error && (
        <p id="trades-error" className="mt-1 text-sm font-semibold text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
