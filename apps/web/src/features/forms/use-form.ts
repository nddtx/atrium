import { useState } from 'react';
import { RequestError } from '../../lib/api.ts';

export interface Form<Values> {
  values: Values;
  set: <Key extends keyof Values>(key: Key, value: Values[Key]) => void;
  /** Replaces all values and clears the messages. */
  reset: (values: Values) => void;
  /** Messages from the server, keyed by dotted path. */
  errors: Record<string, string>;
  /** A message about the whole form. */
  message: string | undefined;
  busy: boolean;
  submit: () => Promise<void>;
  /** Runs another request, such as a test, and shows its errors in this form. */
  attempt: (action: () => Promise<void>) => Promise<void>;
}

/** Form state for a request. The server validates, and its messages end up next to the fields. */
export function useForm<Values extends object>(
  initial: Values | (() => Values),
  onSubmit: (values: Values) => Promise<void>,
): Form<Values> {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function attempt(action: () => Promise<void>): Promise<void> {
    setErrors({});
    setMessage(undefined);
    try {
      await action();
    } catch (error) {
      setErrors(error instanceof RequestError ? error.fields : {});
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  return {
    values,
    errors,
    message,
    busy,
    attempt,
    set: (key, value) => setValues((current) => ({ ...current, [key]: value })),
    reset(next) {
      setValues(next);
      setErrors({});
      setMessage(undefined);
    },
    async submit() {
      setBusy(true);
      await attempt(() => onSubmit(values));
      setBusy(false);
    },
  };
}
