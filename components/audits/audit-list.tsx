"use client";

import { Plus } from "lucide-react";
import Link from "next/link";

import { ListLink, PageHeader } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useRecentRecords } from "@/hooks/use-records";
import { formatNumber } from "@/lib/currency";
import { db } from "@/lib/db/schema";

export function AuditList() {
  const audits = useRecentRecords(db.load_audits);
  return (
    <>
      <PageHeader title="Load audits">
        <Button asChild>
          <Link href="/load-calc/edit">
            <Plus aria-hidden /> New audit
          </Link>
        </Button>
      </PageHeader>
      {!audits && <p>Loading…</p>}
      {audits?.length === 0 && <p>No load audits yet. Start one to size a system.</p>}
      {audits && audits.length > 0 && (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {audits.map(({ id, client_name, site_address, sizing }) => (
            <ListLink
              key={id}
              href={`/load-calc/edit?id=${id}`}
              title={client_name}
              detail={site_address || `${formatNumber(sizing.runningWatts)} W running`}
              aside={
                <span className="shrink-0 font-semibold">{sizing.recommendedInverterKva}kVA</span>
              }
            />
          ))}
        </ul>
      )}
    </>
  );
}
