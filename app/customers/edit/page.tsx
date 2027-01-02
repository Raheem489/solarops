import { Suspense } from "react";

import { CustomerScreen } from "@/components/customers/customer-screen";

export default function Page() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <CustomerScreen />
    </Suspense>
  );
}
