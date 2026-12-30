import { Suspense } from "react";

import { HandoverScreen } from "@/components/handovers/handover-screen";

export default function Page() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <HandoverScreen />
    </Suspense>
  );
}
