"use client";

import { useState } from "react";

import { PasswordField, TextField } from "@/components/forms/fields";
import { Notice } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { getSupabase } from "@/lib/sync/supabase";

type Mode = "sign-in" | "sign-up" | "reset";

const SUBMIT: Record<Mode, string> = {
  "sign-in": "Sign in",
  "sign-up": "Create account",
  reset: "Email me a reset link",
};

export function AuthForm({ ownerEmail }: { ownerEmail: string | null }) {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState(ownerEmail ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function switchTo(next: Mode) {
    setMode(next);
    setError(null);
    setNotice(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setNotice(await authenticate(mode, email.trim(), password));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <p>
        {ownerEmail
          ? `Sign in as ${ownerEmail} to continue backing up this device.`
          : "Sign in to back up your records and use them on another device. The app also works without an account."}
      </p>
      <TextField label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
      {mode !== "reset" && (
        <PasswordField
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
        />
      )}
      {error && (
        <p role="alert" className="font-semibold text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <Notice>
          <p role="status">{notice}</p>
        </Notice>
      )}
      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={busy || !email.trim() || (mode !== "reset" && !password)}
      >
        {busy ? "Please wait…" : SUBMIT[mode]}
      </Button>
      <div className="flex flex-wrap gap-4">
        {mode !== "sign-in" && (
          <Button type="button" variant="ghost" onClick={() => switchTo("sign-in")}>
            Sign in instead
          </Button>
        )}
        {mode === "sign-in" && (
          <>
            <Button type="button" variant="outline" onClick={() => switchTo("sign-up")}>
              Create an account
            </Button>
            <Button type="button" variant="ghost" onClick={() => switchTo("reset")}>
              Forgot password
            </Button>
          </>
        )}
      </div>
    </form>
  );
}

/** Returns a message when the user has to do something else, such as open an email. */
async function authenticate(mode: Mode, email: string, password: string): Promise<string | null> {
  const { auth } = await getSupabase();
  const returnTo = `${window.location.origin}/account`;
  if (mode === "sign-in") {
    const { error } = await auth.signInWithPassword({ email, password });
    if (error) throw error;
    return null;
  }
  if (mode === "sign-up") {
    const { data, error } = await auth.signUp({
      email,
      password,
      options: { emailRedirectTo: returnTo },
    });
    if (error) throw error;
    return data.session
      ? null
      : "Check your email and open the link to confirm your account. Then come back here and sign in.";
  }
  const { error } = await auth.resetPasswordForEmail(email, { redirectTo: returnTo });
  if (error) throw error;
  return "If that email has an account, a reset link is on its way.";
}
