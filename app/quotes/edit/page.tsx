import { Suspense } from "react";

import { QuoteScreen } from "@/components/quotes/quote-screen";

export default function Page() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <QuoteScreen />
    </Suspense>
  );
}
