interface CheckboxListProps<T extends string> {
  legend: string;
  options: readonly { value: T; label: string; detail?: string }[];
  value: readonly T[];
  onChange: (value: T[]) => void;
  /** Shown when there is nothing to choose. */
  empty?: string;
  error?: string | undefined;
}

/** A choice of any number of options. */
export function CheckboxList<T extends string>({
  legend,
  options,
  value,
  onChange,
  empty,
  error,
}: CheckboxListProps<T>) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-medium text-sm">{legend}</legend>
      {options.length === 0 && <p className="text-muted text-sm">{empty}</p>}
      <div className="scroll-area grid max-h-56 gap-x-4 sm:grid-cols-2">
        {options.map((option) => (
          <label key={option.value} className="flex min-w-0 items-center gap-2.5 py-1 text-sm">
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-accent"
              checked={value.includes(option.value)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...value, option.value]
                    : value.filter((other) => other !== option.value),
                )
              }
            />
            <span className="truncate">{option.label}</span>
            {option.detail && <span className="truncate text-muted">{option.detail}</span>}
          </label>
        ))}
      </div>
      {error && <p className="mt-1 text-down text-sm">{error}</p>}
    </fieldset>
  );
}
