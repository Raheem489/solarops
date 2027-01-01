import { Plus, Trash2 } from "lucide-react";

import { TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import type { BankAccount } from "@/types/models";

const MAX_ACCOUNTS = 3;

/** What is wrong with an account, or null. Nigerian account numbers always have 10 digits. */
export function bankAccountProblem(account: BankAccount): string | null {
  if (!/^\d{10}$/.test(account.account_number)) return "Enter the 10-digit account number";
  if (!account.bank_name.trim() || !account.account_name.trim()) {
    return "Enter the bank and account name";
  }
  return null;
}

export function BankAccountsField({
  value,
  onChange,
  showErrors,
}: {
  value: BankAccount[];
  onChange: (accounts: BankAccount[]) => void;
  showErrors: boolean;
}) {
  const change = (id: string, changes: Partial<BankAccount>) =>
    onChange(value.map((a) => (a.id === id ? { ...a, ...changes } : a)));

  return (
    <div className="space-y-4">
      {value.map((account, index) => {
        const problem = bankAccountProblem(account);
        return (
          <fieldset key={account.id} className="min-w-0 rounded-2xl border bg-card p-4">
            <legend className="sr-only">Bank account {index + 1}</legend>
            <div className="space-y-4">
              <TextField
                label="Bank"
                value={account.bank_name}
                onChange={(bank_name) => change(account.id, { bank_name })}
              />
              <TextField
                label="Account number"
                type="tel"
                value={account.account_number}
                onChange={(text) =>
                  change(account.id, { account_number: text.replace(/[\s-]/g, "") })
                }
              />
              <TextField
                label="Account name"
                value={account.account_name}
                onChange={(account_name) => change(account.id, { account_name })}
              />
            </div>
            {showErrors && problem && (
              <p className="mt-2 text-sm font-semibold text-destructive">{problem}</p>
            )}
            <Button
              type="button"
              variant="ghost"
              className="mt-2 -ml-4"
              onClick={() => onChange(value.filter((a) => a.id !== account.id))}
            >
              <Trash2 aria-hidden /> Remove account
            </Button>
          </fieldset>
        );
      })}
      {value.length < MAX_ACCOUNTS && (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() =>
            onChange([
              ...value,
              { id: crypto.randomUUID(), bank_name: "", account_number: "", account_name: "" },
            ])
          }
        >
          <Plus aria-hidden /> Add bank account
        </Button>
      )}
    </div>
  );
}
