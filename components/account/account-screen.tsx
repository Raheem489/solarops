"use client";

import { useEffect, useState } from "react";

import { AuthForm } from "@/components/account/auth-form";
import { NewPasswordForm } from "@/components/account/new-password-form";
import { Facts, Notice } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useSyncStatus, type SyncStatus } from "@/hooks/use-sync-status";
import { formatDeadline } from "@/lib/dates";
import { requestSync, signOut, signOutAndClearDevice } from "@/lib/sync/controller";
import { cloudConfigured, getSupabase } from "@/lib/sync/supabase";

/** `recovery` means the user followed a password reset link. */
type Session = "loading" | "none" | "active" | "recovery";

export function AccountScreen() {
  const session = useAuthSession();
  const status = useSyncStatus();

  if (!cloudConfigured) {
    return <p>Cloud backup is not set up yet. Your records are saved on this device only.</p>;
  }
  if (session === "recovery") return <NewPasswordForm />;
  if (status.problem === "other-account") return <OtherAccount email={status.ownerEmail} />;
  // An expired sign-in cannot be renewed offline, so rely on what this device remembers.
  if (status.ownerEmail && (session === "active" || !status.online)) {
    return <BackupStatus status={status} />;
  }
  if (!status.online) return <p>Connect to the internet to sign in and back up your records.</p>;
  if (session === "loading" || session === "active") return <p>Loading…</p>;
  return <AuthForm ownerEmail={status.ownerEmail} />;
}

function useAuthSession(): Session {
  const [session, setSession] = useState<Session>("loading");
  useEffect(() => {
    if (!cloudConfigured) return;
    let active = true;
    let unsubscribe = () => {};
    getSupabase().then(
      (supabase) => {
        if (!active) return;
        const { data } = supabase.auth.onAuthStateChange((event, current) => {
          if (event === "PASSWORD_RECOVERY") setSession("recovery");
          else if (event === "USER_UPDATED") setSession("active");
          // Ignore the ordinary sign-in event that accompanies a reset link.
          else setSession((old) => (old === "recovery" && current ? old : current ? "active" : "none"));
          if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
            // Supabase holds a lock during this callback, so start syncing after it returns.
            if (current) setTimeout(() => void requestSync(), 0);
          }
        });
        unsubscribe = () => data.subscription.unsubscribe();
      },
      () => {
        if (active) setSession("none");
      },
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return session;
}

const PROBLEMS: Record<Exclude<SyncStatus["problem"], null>, string> = {
  "signed-out": "You are signed out. Sign in again to continue backing up.",
  "other-account": "This device holds another account's records.",
  rejected:
    "Some records could not be backed up. They are safe on this device. Update the app, then try again.",
  failed: "The last backup did not finish. Your records are safe on this device.",
};

function BackupStatus({ status }: { status: SyncStatus }) {
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  function clearDevice() {
    if (!window.confirm("Remove all records from this device? They stay in your cloud backup.")) {
      return;
    }
    void run(
      signOutAndClearDevice,
      "Nothing was removed, because some records are not backed up yet.",
    );
  }

  return (
    <>
      <Facts
        rows={[
          { label: "Account", value: status.ownerEmail ?? "" },
          {
            label: "Last backup",
            value: status.lastSyncedAt ? formatDeadline(status.lastSyncedAt) : "Not yet",
          },
          { label: "Waiting to upload", value: String(status.pending) },
        ]}
      />
      {status.problem && (
        <p role="alert" className="mt-4 font-semibold text-destructive">
          {PROBLEMS[status.problem]}
        </p>
      )}
      {!status.online && (
        <p className="mt-4">You are offline. Backup continues when you reconnect.</p>
      )}
      {failure && (
        <p role="alert" className="mt-4 font-semibold text-destructive">
          {failure}
        </p>
      )}
      <div className="mt-6 space-y-4">
        <Button
          size="lg"
          className="w-full"
          disabled={!status.online || status.running || busy}
          onClick={() => void requestSync()}
        >
          {status.running ? "Backing up…" : "Back up now"}
        </Button>
        <Button
          variant="outline"
          className="w-full"
          disabled={!status.online || busy}
          onClick={() => run(signOut, "Could not sign out. Check your connection.")}
        >
          Sign out
        </Button>
        <Button
          variant="outline"
          className="w-full text-destructive"
          disabled={!status.online || busy}
          onClick={clearDevice}
        >
          Sign out and clear this device
        </Button>
      </div>
    </>
  );
}

function OtherAccount({ email }: { email: string | null }) {
  const [failed, setFailed] = useState(false);
  return (
    <Notice>
      <p className="mb-4">
        This device holds records for {email}, so nothing was synced. Sign out, then sign in as{" "}
        {email}. To use a different account here, first choose “Sign out and clear this device”
        there.
      </p>
      <Button onClick={() => signOut().catch(() => setFailed(true))}>Sign out</Button>
      {failed && (
        <p role="alert" className="mt-2 font-semibold text-destructive">
          Could not sign out. Check your connection.
        </p>
      )}
    </Notice>
  );
}
