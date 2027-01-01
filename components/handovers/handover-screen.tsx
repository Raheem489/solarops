"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useRouter, useSearchParams } from "next/navigation";

import { EquipmentEditor } from "@/components/handovers/equipment-editor";
import { PhotoSection } from "@/components/handovers/photo-section";
import { SignaturePad } from "@/components/handovers/signature-pad";
import { NumberField, TextField } from "@/components/forms/fields";
import { Notice, PageHeader, Section } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useProfile, useRecord } from "@/hooks/use-records";
import { formatNumber } from "@/lib/currency";
import { formatDate } from "@/lib/dates";
import {
  deleteHandover,
  getPhotos,
  handoverProblems,
  handoverReminders,
  reopenHandover,
  signHandover,
  updateHandover,
} from "@/lib/db/handovers";
import { db } from "@/lib/db/schema";
import { handoverTerms } from "@/lib/handoverTerms";
import { handoverPdfFile, preparePdf, shareFile } from "@/lib/pdf/deliver";
import { cn } from "@/lib/utils";
import type { Handover, Profile, SitePhoto } from "@/types/models";

export function HandoverScreen() {
  const id = useSearchParams().get("id") ?? "";
  const handover = useRecord(db.handovers, id);
  const photos = useLiveQuery(() => getPhotos(id), [id]);
  const profile = useProfile();
  if (handover === undefined || profile === undefined || !photos) return <p>Loading…</p>;
  if (!handover || !profile) return <p>This job is not on this device.</p>;
  return <HandoverEditor handover={handover} photos={photos} profile={profile} />;
}

function HandoverEditor({
  handover,
  photos,
  profile,
}: {
  handover: Handover;
  photos: SitePhoto[];
  profile: Profile;
}) {
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const signed = handover.signed_at !== null;
  const solar = handover.job_type === "solar";

  useEffect(() => {
    preparePdf().catch(() => {}); // retried, and reported, when a certificate is requested
  }, []);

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

  function update(change: Parameters<typeof updateHandover>[1]) {
    updateHandover(handover.id, change).then(
      () => setFailure(null),
      () => setFailure(SAVE_FAILED),
    );
  }

  function correct() {
    if (!window.confirm("This removes the client's signature. They will need to sign again."))
      return;
    void run(() => reopenHandover(handover.id), SAVE_FAILED);
  }

  function remove() {
    if (!window.confirm(`Delete the job and photos for ${handover.client_name}?`)) return;
    void run(async () => {
      await deleteHandover(handover.id);
      router.push("/handovers");
    }, SAVE_FAILED);
  }

  return (
    <>
      <PageHeader title={`Job for ${handover.client_name}`} />
      {failure && (
        <p role="alert" className="mb-4 font-semibold text-destructive">
          {failure}
        </p>
      )}
      {signed && (
        <Notice>
          <p className="mb-4">
            Signed by {handover.signed_by} on {formatDate(handover.signed_at!)}.
          </p>
          <div className="flex flex-wrap gap-4">
            <Button
              disabled={busy}
              onClick={() =>
                run(
                  async () => shareFile(await handoverPdfFile(handover, profile)),
                  "Could not make the certificate. Try again.",
                )
              }
            >
              Share certificate PDF
            </Button>
            <Button variant="outline" disabled={busy} onClick={correct}>
              Correct and sign again
            </Button>
          </div>
        </Notice>
      )}

      <fieldset disabled={signed} className="min-w-0">
        {solar ? (
          <Section title="Installed equipment">
            <EquipmentEditor equipment={handover.equipment} canAdd={false} update={update} />
          </Section>
        ) : (
          <>
            <Section title="Work done">
              <TextField
                label="Describe the finished work"
                value={handover.job_description}
                onChange={(job_description) => update(() => ({ job_description }))}
                multiline
              />
            </Section>
            <Section title="Installed items (optional)">
              <p className="mb-4 text-muted-foreground">
                List anything with its own warranty or serial number, such as a pump or water
                heater.
              </p>
              <EquipmentEditor equipment={handover.equipment} canAdd update={update} />
            </Section>
          </>
        )}
        <Section title="Certificate details">
          <div className="space-y-6">
            <TextField
              label="Site address"
              value={handover.site_address}
              onChange={(site_address) => update(() => ({ site_address }))}
            />
            <NumberField
              label="Workmanship warranty (months)"
              value={handover.workmanship_warranty_months}
              max={120}
              integer
              onChange={(workmanship_warranty_months) =>
                update(() => ({ workmanship_warranty_months }))
              }
            />
          </div>
        </Section>
      </fieldset>
      <Section title="Site photos">
        {!solar && !signed && (
          <p className="mb-4 text-muted-foreground">Take the first photo before work starts.</p>
        )}
        <PhotoSection
          handoverId={handover.id}
          jobType={handover.job_type}
          photos={photos}
          locked={signed}
        />
      </Section>

      <Section title={solar ? "Approved appliances" : "Terms"}>
        {solar && (
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
            {handover.approved_loads.map((load) => (
              <li key={load.appliance_id} className="flex justify-between gap-4 px-4 py-3">
                <span>
                  {load.quantity} x {load.name}
                </span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {formatNumber(load.running_watts)} W
                </span>
              </li>
            ))}
          </ul>
        )}
        <ol className={cn("list-decimal space-y-2 pl-6", solar && "mt-4")}>
          {(handover.signed_terms ?? handoverTerms(handover)).map((term) => (
            <li key={term}>{term}</li>
          ))}
        </ol>
      </Section>

      {!signed && <SignOff handover={handover} photoCount={photos.length} />}

      <Button
        variant="outline"
        className="mt-8 w-full text-destructive"
        disabled={busy}
        onClick={remove}
      >
        Delete job
      </Button>
    </>
  );
}

const SAVE_FAILED = "The last change was not saved. Check that this phone has free space.";

function SignOff({ handover, photoCount }: { handover: Handover; photoCount: number }) {
  const [name, setName] = useState(handover.client_name);
  const [signature, setSignature] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const problems = handoverProblems(handover);
  const reminders = handoverReminders(handover, photoCount);

  async function sign() {
    if (!signature) return;
    try {
      await signHandover(handover.id, { signed_by: name.trim(), signature_data_url: signature });
      window.scrollTo(0, 0);
    } catch {
      setFailed(true);
    }
  }

  return (
    <Section title="Client sign-off">
      <p className="mb-6">
        Hand the phone to the client. By signing, they accept the{" "}
        {handover.job_type === "solar" ? "appliance list" : "work"} and terms above.
      </p>
      <div className="space-y-4">
        <TextField label="Name of person signing" value={name} onChange={setName} />
        <SignaturePad label="Client signature" onChange={setSignature} />
        {problems.length > 0 && (
          <ul className="space-y-1 font-semibold text-destructive">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
        {reminders.length > 0 && (
          <Notice>
            <ul className="space-y-1">
              {reminders.map((reminder) => (
                <li key={reminder}>{reminder} You can still sign.</li>
              ))}
            </ul>
          </Notice>
        )}
        {failed && (
          <p role="alert" className="font-semibold text-destructive">
            The signature was not saved. Check that this phone has free space, then try again.
          </p>
        )}
        <Button
          size="lg"
          className="w-full"
          disabled={!signature || !name.trim() || problems.length > 0}
          onClick={sign}
        >
          Accept and sign
        </Button>
      </div>
    </Section>
  );
}
