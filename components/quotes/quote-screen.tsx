"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { BomEditor } from "@/components/quotes/bom-editor";
import { NewQuote, QUOTE_STEPS } from "@/components/quotes/new-quote";
import { DocumentPreview } from "@/components/quotes/document-preview";
import { QuoteDetails } from "@/components/quotes/quote-details";
import { QuoteStatusChip } from "@/components/quotes/quote-list";
import { rateAge } from "@/components/quotes/rate-age";
import { NumberField, TextField } from "@/components/forms/fields";
import {
  ActionBar,
  Facts,
  Notice,
  PageHeader,
  Section,
  Steps,
} from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useNow } from "@/hooks/use-now";
import { useProfile, useRecord } from "@/hooks/use-records";
import { formatNaira, formatNumber } from "@/lib/currency";
import {
  isExpired,
  markQuoteAccepted,
  markQuoteSent,
  quoteProblems,
  reviseQuote,
  updateDraftQuote,
  usesDollars,
} from "@/lib/db/quotes";
import { openHandover } from "@/lib/db/handovers";
import { softDeleteRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { formatDeadline, formatHours } from "@/lib/dates";
import { downloadFile, preparePdf, quotePdfFile, shareFile } from "@/lib/pdf/deliver";
import { priceQuote } from "@/lib/quoteMath";
import { buildQuoteMessage, quotePayback, whatsAppUrl } from "@/lib/whatsapp";
import type { Profile, Quote } from "@/types/models";

const PDF_FAILED = "Could not make the PDF. Try again.";

export function QuoteScreen() {
  const id = useSearchParams().get("id");
  return id ? <ExistingQuote key={id} id={id} /> : <NewQuote />;
}

function ExistingQuote({ id }: { id: string }) {
  const quote = useRecord(db.quotes, id);
  const profile = useProfile();
  if (quote === undefined || profile === undefined) return <p>Loading…</p>;
  if (!quote || !profile) return <p>This quote is not on this device.</p>;
  return <QuoteEditor quote={quote} profile={profile} />;
}

function QuoteEditor({ quote, profile }: { quote: Quote; profile: Profile }) {
  const router = useRouter();
  const now = useNow();
  const [step, setStep] = useState(1);
  const [saveFailed, setSaveFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    preparePdf().catch(() => {}); // retried, and reported, when a PDF is requested
  }, []);

  const pricing = priceQuote(quote);
  const payback = quotePayback(quote);
  const problems = quoteProblems(quote);
  const isDraft = quote.status === "draft";
  const solar = quote.job_type === "solar";
  const age = rateAge(profile.rate_updated_at, now);

  const canSend = problems.length === 0 && !isExpired(quote, now);

  function goTo(next: number) {
    setStep(next);
    window.scrollTo(0, 0);
  }

  function track(save: Promise<void>) {
    save.then(
      () => setSaveFailed(false),
      () => setSaveFailed(true),
    );
  }
  const update = (change: Parameters<typeof updateDraftQuote>[1]) =>
    track(updateDraftQuote(quote.id, change));

  /** Shows progress and reports failure for actions the user waits on. */
  async function run(action: () => Promise<void>, message: string) {
    setBusy(true);
    setFailure(null);
    try {
      await action();
    } catch {
      setFailure(message);
    } finally {
      setBusy(false);
    }
  }

  function newDeadline(): string {
    return new Date(Date.now() + profile.quote_validity_hours * 60 * 60 * 1000).toISOString();
  }

  /** Locks a draft first, so that what the client receives can no longer change. */
  async function sharePdf() {
    if (isDraft) await markQuoteSent(quote.id, newDeadline());
    const current = await db.quotes.get(quote.id);
    if (current) await shareFile(await quotePdfFile(current, profile));
  }

  async function startHandover() {
    const handover = await openHandover(quote);
    router.push(`/handovers/edit?id=${handover.id}`);
  }

  function shareText() {
    const validUntil = isDraft ? newDeadline() : quote.valid_until!;
    if (isDraft) track(markQuoteSent(quote.id, validUntil));
    // Opened in the same tap, because browsers block pop-ups that come after a wait.
    window.open(
      whatsAppUrl(quote.client_phone, buildQuoteMessage(quote, profile, validUntil)),
      "_blank",
      "noopener",
    );
  }

  async function remove() {
    if (!window.confirm(`Delete the quote for ${quote.client_name}?`)) return;
    await softDeleteRecord(db.quotes, quote.id);
    router.push("/quotes");
  }

  const exchangeRate = (
    <Section title="Exchange rate">
      <div className="grid grid-cols-2 gap-4">
        <NumberField
          label="Naira per $"
          value={quote.usd_to_ngn_rate}
          min={1}
          onChange={(usd_to_ngn_rate) => update(() => ({ usd_to_ngn_rate }))}
        />
        <NumberField
          label="Buffer (%)"
          value={quote.fx_buffer_percentage}
          max={100}
          onChange={(fx_buffer_percentage) => update(() => ({ fx_buffer_percentage }))}
        />
      </div>
      <p className="mt-2">
        Dollar items are priced at{" "}
        <strong className="tabular-nums">{formatNaira(pricing.effectiveRate)}</strong> per dollar.
      </p>
      {isDraft && age.stale && profile.usd_to_ngn_rate > 0 && (
        <p className="mt-2 font-semibold text-destructive">
          Your saved rate was set {age.label}. Check today&apos;s rate.
        </p>
      )}
    </Section>
  );

  const savings = (
    <Section title="Generator savings">
      <div className="grid grid-cols-2 items-end gap-4">
        <NumberField
          label="Fuel per week (₦)"
          value={quote.weekly_fuel_spend_ngn}
          onChange={(weekly_fuel_spend_ngn) => update(() => ({ weekly_fuel_spend_ngn }))}
        />
        <NumberField
          label="Grid hours per day"
          value={quote.grid_hours_per_day}
          max={24}
          onChange={(grid_hours_per_day) => update(() => ({ grid_hours_per_day }))}
        />
      </div>
      {quote.weekly_fuel_spend_ngn > 0 && (
        <div className="mt-4">
          <Facts
            rows={[
              { label: "Saved per month", value: formatNaira(payback.monthlySavingsNgn) },
              { label: "Saved per year", value: formatNaira(payback.annualSavingsNgn) },
              {
                label: "Payback",
                value:
                  payback.paybackMonths === null
                    ? "No fuel savings"
                    : `${formatNumber(payback.paybackMonths)} months`,
                strong: true,
              },
            ]}
          />
          {payback.fuelReplacedFraction > 0 && payback.fuelReplacedFraction < 1 && (
            <p className="mt-2">
              Outages last longer than daylight plus the {quote.autonomy_hours} backup hours, so
              this counts {formatNumber(payback.fuelReplacedFraction * 100, 0)}% of the fuel as
              saved.
            </p>
          )}
        </div>
      )}
    </Section>
  );

  const actions = (
    <div className="mt-6 space-y-4">
      {problems.length > 0 && (
        <ul className="space-y-1 font-semibold text-destructive">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
      <Button size="lg" className="w-full" disabled={!canSend} onClick={shareText}>
        {isDraft ? "Send on WhatsApp" : "Send again on WhatsApp"}
      </Button>
      <Button
        size="lg"
        variant="outline"
        className="w-full"
        disabled={busy || !canSend}
        onClick={() => run(sharePdf, PDF_FAILED)}
      >
        {isDraft ? "Send as PDF" : "Share PDF"}
      </Button>
      {isDraft && (
        <p className="text-muted-foreground">
          Sending locks the quote and keeps it valid for {formatHours(profile.quote_validity_hours)}
          . When the client agrees, mark it as accepted here.
        </p>
      )}
      {isDraft && (
        <Button
          variant="ghost"
          className="w-full"
          disabled={busy || quote.items.length === 0}
          onClick={() =>
            run(async () => downloadFile(await quotePdfFile(quote, profile)), PDF_FAILED)
          }
        >
          Preview draft PDF
        </Button>
      )}
      {failure && (
        <p role="alert" className="font-semibold text-destructive">
          {failure}
        </p>
      )}
    </div>
  );

  return (
    <>
      <PageHeader title={quote.client_name ? `Quote for ${quote.client_name}` : "Quote"}>
        <QuoteStatusChip quote={quote} now={now} />
      </PageHeader>
      {saveFailed && (
        <p role="alert" className="mb-4 font-semibold text-destructive">
          The last change was not saved. Check that this phone has free space.
        </p>
      )}

      {quote.status === "sent" && (
        <Notice>
          <p className="mb-4">
            {isExpired(quote, now)
              ? `Expired ${formatDeadline(quote.valid_until!)}. ${
                  usesDollars(quote) ? "Revise it at today's rate" : "Revise it"
                } before the client pays.`
              : `Valid until ${formatDeadline(quote.valid_until!)}. It is locked so that it matches what the client received.`}
          </p>
          <div className="flex flex-wrap gap-4">
            {!isExpired(quote, now) && (
              <Button onClick={() => track(markQuoteAccepted(quote.id))}>Client accepted</Button>
            )}
            <Button variant="outline" onClick={() => track(reviseQuote(quote.id, profile))}>
              {usesDollars(quote) && profile.usd_to_ngn_rate > 0
                ? `Revise at ${formatNaira(profile.usd_to_ngn_rate)}/$`
                : "Revise quote"}
            </Button>
          </div>
        </Notice>
      )}

      {quote.status === "accepted" && (
        <Notice>
          <p className="mb-4">
            {solar
              ? "Accepted. After installation, record serial numbers and get the client's signature."
              : "Accepted. Open the job to take a photo before work begins, and to get the client's signature when it is finished."}
          </p>
          <Button
            disabled={busy}
            onClick={() => run(startHandover, "Could not open the job. Try again.")}
          >
            Open job
          </Button>
        </Notice>
      )}

      {isDraft && <Steps labels={QUOTE_STEPS} current={step} onSelect={goTo} />}

      {isDraft && step === 0 && (
        <>
          <QuoteDetails quote={quote} update={update} />
          {solar && exchangeRate}
        </>
      )}

      {isDraft && step === 1 && (
        <div className="-mt-4">
          <Section title={solar ? "Equipment" : "Materials"}>
            <BomEditor quote={quote} effectiveRate={pricing.effectiveRate} update={update} />
          </Section>
          {solar ? (
            <>
              <NumberField
                className="mt-6"
                label="Cables, breakers, mounting and workmanship (%)"
                value={quote.bos_percentage}
                max={200}
                onChange={(bos_percentage) => update(() => ({ bos_percentage }))}
              />
              {savings}
            </>
          ) : (
            <>
              {usesDollars(quote) && exchangeRate}
              <Section title="Labour">
                <BomEditor
                  quote={quote}
                  labour
                  effectiveRate={pricing.effectiveRate}
                  update={update}
                />
              </Section>
            </>
          )}
        </div>
      )}

      {isDraft && step === 2 && (
        <>
          <TextField
            label="Payment terms"
            value={quote.payment_milestones}
            onChange={(payment_milestones) => update(() => ({ payment_milestones }))}
            multiline
            className="mb-6"
          />
          <DocumentPreview quote={quote} profile={profile} />
          <Button asChild variant="ghost" className="mt-2 w-full">
            <Link href="/settings/documents">
              {profile.bank_accounts.length > 0
                ? "Change document style"
                : "Add bank details and choose a style"}
            </Link>
          </Button>
          {actions}
        </>
      )}

      {!isDraft && (
        <div className="mt-6">
          <DocumentPreview quote={quote} profile={profile} />
          {actions}
        </div>
      )}

      {(!isDraft || step === 2) && (
        <Button variant="outline" className="mt-4 w-full text-destructive" onClick={remove}>
          Delete quote
        </Button>
      )}

      {isDraft && step < 2 && (
        <ActionBar>
          <p className="min-w-0">
            <span className="block text-sm text-muted-foreground">Total</span>
            <span className="block text-2xl font-extrabold wrap-anywhere tabular-nums">
              {formatNaira(pricing.totalNgn)}
            </span>
          </p>
          <Button className="shrink-0" onClick={() => goTo(step + 1)}>
            {step === 0 ? "Next: items" : "Next: preview"}
          </Button>
        </ActionBar>
      )}
    </>
  );
}
