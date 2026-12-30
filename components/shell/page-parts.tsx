import Link from "next/link";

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
    <dl className="divide-y rounded-lg border">
      {rows.map(({ label, value, strong }) => (
        <div key={label} className="flex items-baseline justify-between gap-4 px-4 py-3">
          <dt className={strong ? "font-bold" : undefined}>{label}</dt>
          <dd className={`min-w-0 text-right wrap-anywhere tabular-nums ${strong ? "text-xl font-bold" : "font-semibold"}`}>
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
        className="flex min-h-16 items-center justify-between gap-4 px-4 py-3 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span className="min-w-0">
          <span className="block truncate font-semibold">{title}</span>
          <span className="block text-muted-foreground">{detail}</span>
        </span>
        {aside}
      </Link>
    </li>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border-l-4 border-primary bg-muted p-4">{children}</div>;
}
