import Link from "next/link";

import type { Tone } from "@/lib/attention";
import { initials } from "@/lib/text";
import { cn } from "@/lib/utils";

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-2xl font-bold">{title}</h1>
      {children}
    </div>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-4 text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Label and value pairs, e.g. results and totals. */
export function Facts({ rows }: { rows: { label: string; value: string; strong?: boolean }[] }) {
  return (
    <dl className="divide-y overflow-hidden rounded-2xl border bg-card">
      {rows.map(({ label, value, strong }) => (
        <div key={label} className="flex items-baseline justify-between gap-4 px-4 py-3">
          <dt className={strong ? "font-bold" : undefined}>{label}</dt>
          <dd
            className={`min-w-0 text-right wrap-anywhere tabular-nums ${strong ? "text-xl font-bold" : "font-semibold"}`}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function ListLink({
  href,
  title,
  detail,
  aside,
}: {
  href: string;
  title: string;
  detail: string;
  aside?: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        prefetch={false}
        className="flex min-h-16 items-center gap-3 px-4 py-3 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-bold text-primary"
        >
          {initials(title)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{title}</span>
          <span className="block text-muted-foreground">{detail}</span>
        </span>
        {aside}
      </Link>
    </li>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border bg-card p-4">{children}</div>;
}

const TONES: Record<Tone, string> = {
  neutral: "bg-stone-200 text-stone-900",
  warning: "bg-amber-100 text-amber-900",
  danger: "bg-red-100 text-red-800",
  success: "bg-green-100 text-green-900",
};

export function Chip({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-block rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap",
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

/** The steps of a form, each of which can be opened directly. */
export function Steps({
  labels,
  current,
  onSelect,
}: {
  labels: string[];
  current: number;
  onSelect?: (index: number) => void;
}) {
  return (
    <ol className="mb-6 grid auto-cols-fr grid-flow-col gap-2">
      {labels.map((label, index) => (
        <li key={label}>
          <button
            type="button"
            disabled={!onSelect}
            onClick={() => onSelect?.(index)}
            aria-current={index === current ? "step" : undefined}
            className={cn(
              "h-11 w-full rounded-t-md border-b-4 text-sm font-semibold outline-none enabled:hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring",
              index <= current ? "border-primary" : "border-border",
              index === current ? "text-primary" : "text-muted-foreground",
            )}
          >
            {label}
          </button>
        </li>
      ))}
    </ol>
  );
}

/** Stays at the foot of the screen on pages that hide the tab bar. */
export function ActionBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t bg-card pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
        {children}
      </div>
    </div>
  );
}
