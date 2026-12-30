import { Suspense } from "react";

import { AuditScreen } from "@/components/audits/audit-screen";

export default function Page() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <AuditScreen />
    </Suspense>
  );
}
