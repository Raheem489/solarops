import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";

const LIMIT = 4;

interface Option {
  key: string;
  title: string;
  detail: string;
}

/** Saved records that fit what is being typed in the field above. Tapping one fills the form. */
export function Suggestions<T extends Option>({
  label,
  options,
  onChoose,
}: {
  label: string;
  options: T[];
  onChoose: (option: T) => void;
}) {
  if (options.length === 0) return null;
  return (
    <div className="mt-2 overflow-hidden rounded-xl border bg-card">
      <p className="px-4 pt-3 pb-1 text-sm text-muted-foreground">{label}</p>
      <OptionRows
        options={options.slice(0, LIMIT)}
        onChoose={(option) => {
          // The field shows what was typed until it loses focus, which not every browser does here.
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
          onChoose(option);
        }}
      />
      {options.length > LIMIT && (
        <p className="border-t px-4 py-2 text-sm text-muted-foreground">
          Type to find {options.length - LIMIT} more
        </p>
      )}
    </div>
  );
}

/** Records found in past quotes, to add one at a time or together. */
export function PastRecords<T extends Option>({
  options,
  onAdd,
}: {
  options: T[];
  onAdd: (options: T[]) => void;
}) {
  return (
    <>
      <div className="overflow-hidden rounded-2xl border bg-card">
        <OptionRows options={options} onChoose={(option) => onAdd([option])} adds />
      </div>
      {options.length > 1 && (
        <Button
          type="button"
          variant="outline"
          className="mt-4 w-full"
          onClick={() => onAdd(options)}
        >
          Add all {options.length}
        </Button>
      )}
    </>
  );
}

function OptionRows<T extends Option>({
  options,
  onChoose,
  adds = false,
}: {
  options: T[];
  onChoose: (option: T) => void;
  adds?: boolean;
}) {
  return (
    <ul className="divide-y">
      {options.map((option) => (
        <li key={option.key}>
          <button
            type="button"
            onClick={() => onChoose(option)}
            className="flex min-h-12 w-full items-center justify-between gap-4 px-4 py-2 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
          >
            <span className="min-w-0 font-semibold wrap-anywhere">
              {adds && <span className="sr-only">Add </span>}
              {option.title}
            </span>
            <span className="flex shrink-0 items-center gap-3 text-sm text-muted-foreground tabular-nums">
              {option.detail}
              {adds && <Plus aria-hidden className="size-5 text-primary" />}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
