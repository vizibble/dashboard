import { XIcon } from '@phosphor-icons/react';
import { useState, type KeyboardEvent } from 'react';
import { z } from 'zod';

import { Button } from '@/app/shared/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { cn } from '@/app/shared/utils/cn';

const emailSchema = z.email();

/** Splits typed or pasted lists ("a@x.com, b@y.com; c@z.com") into addresses. */
function splitAddresses(text: string) {
  return text
    .split(/[\s,;]+/)
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

function invalidMessage(invalid: string[]) {
  if (invalid.length === 0) {
    return null;
  }

  return `${invalid.join(', ')} ${invalid.length === 1 ? "isn't a valid email address" : "aren't valid email addresses"}.`;
}

type EmailChipsFieldProps = {
  id: string;
  label: string;
  value: string[];
  onChange: (emails: string[]) => void;
  /** Addresses already used elsewhere in the same form (for example in Cc). */
  taken?: ReadonlySet<string>;
  /** The most addresses the whole form allows, counting `taken`. */
  max: number;
  /** A <datalist> id with suggestions such as teammates' addresses. */
  suggestionsId?: string;
  required?: boolean;
  /** A problem to show after a save was tried, such as nobody added yet. */
  error?: string;
};

/**
 * Email addresses as removable chips. Enter, comma, paste or leaving the field turns text into
 * chips; invalid addresses stay in the field with a message so nothing typed is lost.
 */
export function EmailChipsField({
  id,
  label,
  value,
  onChange,
  taken,
  max,
  suggestionsId,
  required,
  error: submitError,
}: EmailChipsFieldProps) {
  const [text, setText] = useState('');

  const [typedError, setError] = useState<string | null>(null);

  const error = typedError ?? submitError ?? null;

  const commit = (raw: string) => {
    const addresses = [...new Set(splitAddresses(raw))];

    const used = new Set(value);

    for (const email of taken ?? []) {
      used.add(email);
    }

    const invalid = addresses.filter((address) => !emailSchema.safeParse(address).success);

    const fresh = addresses.filter((address) => !invalid.includes(address) && !used.has(address));

    if (used.size + fresh.length > max) {
      setError(`You can add at most ${max} addresses.`);

      return;
    }
    if (fresh.length > 0) {
      onChange([...value, ...fresh]);
    }
    setText(invalid.join(', '));
    setError(invalidMessage(invalid));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter that confirms an IME composition (Chinese, Japanese, Korean input) is not a commit.
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (event.key === 'Enter' || event.key === ',' || event.key === ';') {
      event.preventDefault();
      commit(text);

      return;
    }
    const last = value.at(-1);

    if (event.key === 'Backspace' && !text && last) {
      onChange(value.filter((email) => email !== last));
    }
  };

  return (
    <Field>
      <FieldLabel htmlFor={id} required={required}>
        {label}
      </FieldLabel>
      <div
        className={cn(
          'border-input focus-within:border-ring focus-within:ring-ring/50 flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border px-2 py-1.5 focus-within:ring-[3px]',
          error && 'border-destructive',
        )}
      >
        {value.map((email) => (
          <span
            key={email}
            className="bg-muted inline-flex max-w-full items-center gap-0.5 rounded-full py-0.5 pr-0.5 pl-2.5 text-xs"
          >
            <span className="truncate">{email}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-6 rounded-full"
              aria-label={`Remove ${email}`}
              onClick={() => onChange(value.filter((current) => current !== email))}
            >
              <XIcon className="size-3" />
            </Button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          inputMode="email"
          autoComplete="off"
          list={suggestionsId}
          placeholder={value.length === 0 ? 'name@company.com' : ''}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => commit(text)}
          onPaste={(event) => {
            event.preventDefault();
            commit(text + event.clipboardData.getData('text'));
          }}
          aria-invalid={Boolean(error) || undefined}
          className="placeholder:text-muted-foreground min-w-40 flex-1 bg-transparent py-0.5 text-base outline-none md:text-sm"
        />
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
}
