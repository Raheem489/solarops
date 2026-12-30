"use client";

import { useState } from "react";

import { PasswordField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { getSupabase } from "@/lib/sync/supabase";

export function NewPasswordForm() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { auth } = await getSupabase();
      const result = await auth.updateUser({ password });
      if (result.error) throw result.error;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <PasswordField
        label="New password"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
      />
      {error && (
        <p role="alert" className="font-semibold text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={busy || !password}>
        Save new password
      </Button>
    </form>
  );
}
