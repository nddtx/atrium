import { type Check, type CheckType, checkTypeLabels, dnsRecordTypes } from '@atrium/shared';
import { Field, NumberInput, Select, Switch, TextInput } from '../../ui/field.tsx';

/** Form state for a check. Number fields can be empty while someone is typing. */
export type CheckDraft = { type: CheckType } & Record<string, unknown>;

const timing = { interval: 60, timeout: 10, retries: 1 };

const defaults: Record<CheckType, Record<string, unknown>> = {
  none: {},
  http: {
    url: '',
    method: 'GET',
    expectedStatus: '200-299',
    keyword: '',
    keywordMode: 'present',
    followRedirects: true,
    ignoreTlsErrors: false,
    ...timing,
  },
  tcp: { host: '', port: null, ...timing },
  ping: { host: '', ...timing },
  dns: { hostname: '', recordType: 'A', resolver: '', expectedValue: '', ...timing },
};

/** Switches the type, but keeps the timing that was already chosen. */
export function changeCheckType(check: CheckDraft, type: CheckType): CheckDraft {
  const { interval, timeout, retries } = check;
  const kept = interval === undefined ? {} : { interval, timeout, retries };
  return { ...defaults[type], ...(type !== 'none' && kept), type };
}

export const newCheck = (type: CheckType): CheckDraft => ({ ...defaults[type], type });
export const toDraft = (check: Check): CheckDraft => ({ ...check });

const typeOptions = (Object.keys(checkTypeLabels) as CheckType[]).map((value) => ({
  value,
  label: checkTypeLabels[value],
}));

const optionsOf = <T extends string>(values: readonly T[]) =>
  values.map((value) => ({ value, label: value }));

interface CheckFieldsProps {
  check: CheckDraft;
  onChange: (check: CheckDraft) => void;
  errors: Record<string, string>;
}

export function CheckFields({ check, onChange, errors }: CheckFieldsProps) {
  const set = (key: string) => (value: unknown) => onChange({ ...check, [key]: value });
  const text = (key: string) => ({ value: String(check[key] ?? ''), onChange: set(key) });
  const number = (key: string) => ({ value: check[key] as number | null, onChange: set(key) });
  const error = (key: string) => errors[`check.${key}`];

  return (
    <>
      <Field label="Check" error={errors.check}>
        <Select
          value={check.type}
          options={typeOptions}
          onChange={(type) => onChange(changeCheckType(check, type))}
        />
      </Field>
      {check.type === 'http' && (
        <>
          <Field
            label="Address to check"
            help="Leave empty to check the address above."
            error={error('url')}
          >
            <TextInput type="url" {...text('url')} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Method">
              <Select {...text('method')} options={optionsOf(['GET', 'HEAD', 'POST'])} />
            </Field>
            <Field
              label="Accepted status codes"
              help="For example 200-299,401"
              error={error('expectedStatus')}
            >
              <TextInput {...text('expectedStatus')} />
            </Field>
            <Field label="Text to look for" error={error('keyword')}>
              <TextInput {...text('keyword')} />
            </Field>
            {check.keyword ? (
              <Field label="The text must be">
                <Select
                  {...text('keywordMode')}
                  options={[
                    { value: 'present', label: 'On the page' },
                    { value: 'absent', label: 'Missing from the page' },
                  ]}
                />
              </Field>
            ) : null}
          </div>
          <Switch
            label="Follow redirects"
            checked={check.followRedirects === true}
            onChange={set('followRedirects')}
          />
          <Switch
            label="Accept invalid certificates"
            help="For services with a self-signed certificate."
            checked={check.ignoreTlsErrors === true}
            onChange={set('ignoreTlsErrors')}
          />
        </>
      )}
      {check.type === 'tcp' && (
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Field label="Host" required error={error('host')}>
            <TextInput placeholder="nas.local" {...text('host')} />
          </Field>
          <Field label="Port" required error={error('port')}>
            <NumberInput min={1} max={65535} {...number('port')} />
          </Field>
        </div>
      )}
      {check.type === 'ping' && (
        <Field label="Host" required error={error('host')}>
          <TextInput placeholder="192.168.1.1" {...text('host')} />
        </Field>
      )}
      {check.type === 'dns' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name to look up" required error={error('hostname')}>
            <TextInput placeholder="example.com" {...text('hostname')} />
          </Field>
          <Field label="Record type">
            <Select {...text('recordType')} options={optionsOf(dnsRecordTypes)} />
          </Field>
          <Field label="DNS server" help="Empty uses the system's own." error={error('resolver')}>
            <TextInput placeholder="1.1.1.1" {...text('resolver')} />
          </Field>
          <Field
            label="Expected value"
            help="Optional. One record must contain it."
            error={error('expectedValue')}
          >
            <TextInput {...text('expectedValue')} />
          </Field>
        </div>
      )}
      {check.type !== 'none' && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Interval (seconds)" error={error('interval')}>
            <NumberInput min={10} {...number('interval')} />
          </Field>
          <Field label="Timeout (seconds)" error={error('timeout')}>
            <NumberInput min={1} max={120} {...number('timeout')} />
          </Field>
          <Field label="Retries" error={error('retries')}>
            <NumberInput min={0} max={10} {...number('retries')} />
          </Field>
        </div>
      )}
    </>
  );
}
