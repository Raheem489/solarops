"use client";

import { useState } from "react";

import { TextField } from "@/components/forms/fields";
import { ListLink, PageHeader } from "@/components/shell/page-parts";
import { useRecentRecords } from "@/hooks/use-records";
import { formatDate } from "@/lib/dates";
import { matchesSearch } from "@/lib/db/handovers";
import { db } from "@/lib/db/schema";

export function HandoverList() {
  const [query, setQuery] = useState("");
  const handovers = useRecentRecords(db.handovers);
  if (!handovers) return <p>Loading…</p>;

  const found = handovers.filter((h) => matchesSearch(h, query));
  return (
    <>
      <PageHeader title="Handovers" />
      {handovers.length === 0 ? (
        <p>No handovers yet. When a client accepts a quote, open its handover from the quote.</p>
      ) : (
        <>
          <TextField
            label="Search"
            hint="Client, supplier or serial number"
            value={query}
            onChange={setQuery}
            className="mb-6"
          />
          {found.length === 0 && <p>Nothing matches “{query}”.</p>}
          {found.length > 0 && (
            <ul className="divide-y rounded-lg border">
              {found.map((h) => (
                <ListLink
                  key={h.id}
                  href={`/handovers/edit?id=${h.id}`}
                  title={h.client_name}
                  detail={h.signed_at ? `Signed ${formatDate(h.signed_at)}` : "Not signed yet"}
                  aside={
                    <span className="shrink-0 font-semibold">{h.signed_at ? "Done" : "Open"}</span>
                  }
                />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
