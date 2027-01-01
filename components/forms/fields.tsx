"use client";

import { useId, useState } from "react";

import { formatNumber } from "@/lib/currency";
import { cn } from "@/lib/utils";

const inputClass =
  "h-12 w-full rounded-md border border-input bg-card px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:bg-muted disabled:text-foreground aria-invalid:border-destructive";

interface FieldProps {
  label: string;
  hint?: string;
  error?: string | null;
  className?: string;
  children: (props: {
    id: string;
    className: string;
    "aria-invalid"?: true;
    "aria-describedby"?: string;
  }) => React.ReactNode;
}

function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block font-semibold">
        {label}
      </label>
      {children({
        id,
        className: inputClass,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": note ? `${id}-note` : undefined,
      })}
      {note && (
        <p
          id={`${id}-note`}
          className={cn(
            "mt-1 text-sm",
            error ? "font-semibold text-destructive" : "text-muted-foreground",
          )}
        >
          {note}
        </p>
      )}
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string | null;
  className?: string;
  multiline?: boolean;
  type?: "text" | "tel" | "email";
  autoComplete?: string;
}

/** Shows what is being typed while focused, and the saved value otherwise. */
export function TextField({
  value,
  onChange,
  multiline,
  type = "text",
  autoComplete = "off",
  ...field
}: TextFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const props = {
    value: draft ?? value,
    autoComplete,
    onFocus: () => setDraft(value),
    onBlur: () => setDraft(null),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setDraft(e.target.value);
      onChange(e.target.value);
    },
  };
  return (
    <Field {...field}>
      {({ className, ...rest }) =>
        multiline ? (
          <textarea {...rest} {...props} rows={3} className={cn(className, "h-auto py-3")} />
        ) : (
          <input {...rest} {...props} type={type} className={className} />
        )
      }
    </Field>
  );
}

export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
}) {
  return (
    <Field label={label}>
      {(props) => (
        <input
          {...props}
          type="password"
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  integer?: boolean;
  hint?: string;
  className?: string;
}

/** Reports only valid numbers. An invalid entry shows an error and reverts on leaving the field. */
export function NumberField({
  value,
  onChange,
  min = 0,
  max = 1e12,
  integer = false,
  ...field
}: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const error = draft !== null && parse(draft) === null ? describeRange(min, max, integer) : null;

  function parse(text: string): number | null {
    const clean = text.replace(/[,\s]/g, "");
    if (!/^(\d+\.?\d*|\.\d+)$/.test(clean)) return null;
    const number = Number(clean);
    return number >= min && number <= max && (!integer || Number.isInteger(number)) ? number : null;
  }

  return (
    <Field {...field} error={error}>
      {(props) => (
        <input
          {...props}
          inputMode={integer ? "numeric" : "decimal"}
          autoComplete="off"
          value={draft ?? formatNumber(value, 4)}
          onFocus={(e) => {
            setDraft(String(value));
            const input = e.currentTarget;
            requestAnimationFrame(() => {
              // select() takes focus back in some browsers, so skip it if the user has moved on.
              if (document.activeElement === input) input.select();
            });
          }}
          onBlur={() => setDraft(null)}
          onChange={(e) => {
            setDraft(e.target.value);
            const number = parse(e.target.value);
            if (number !== null) onChange(number);
          }}
        />
      )}
    </Field>
  );
}

function describeRange(min: number, max: number, integer: boolean): string {
  const kind = integer ? "a whole number" : "a number";
  return max >= 1e12 ? `Enter ${kind}, ${min} or more` : `Enter ${kind} from ${min} to ${max}`;
}

interface SelectFieldProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  hint?: string;
  className?: string;
}

export function SelectField<T extends string>({
  value,
  options,
  onChange,
  ...field
}: SelectFieldProps<T>) {
  return (
    <Field {...field}>
      {(props) => (
        <select {...props} value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
