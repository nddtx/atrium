import type { SettingsView } from '@atrium/shared';
import { useBootstrap } from '../../lib/queries.ts';
import { Field, NumberInput, Select, Switch, TextInput } from '../../ui/field.tsx';
import { timeZoneOptions } from '../forms/time-zones.ts';
import { Section } from './section.tsx';
import { SettingsForm, useSettingsForm, WithSettings } from './settings-form.tsx';

export function GeneralSection() {
  return <WithSettings>{(view) => <GeneralForm view={view} />}</WithSettings>;
}

function GeneralForm({ view }: { view: SettingsView }) {
  const { pages } = useBootstrap();
  const { form, bind, bindNumber, describe, values } = useSettingsForm('general', view);
  return (
    <SettingsForm form={form}>
      <Section title="Site">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Site title" {...describe('siteTitle')}>
            <TextInput {...bind('siteTitle')} />
          </Field>
          <Field label="Home page" help="Opens first." {...describe('homePage')}>
            <Select
              {...bind('homePage')}
              options={[
                { value: '', label: 'First page' },
                ...pages.map((page) => ({ value: page.id, label: page.name })),
              ]}
            />
          </Field>
          <div className="sm:col-span-2">
            <Switch
              label="Open links in a new tab"
              checked={values.openLinksInNewTab}
              onChange={bind('openLinksInNewTab').onChange}
              managed={describe('openLinksInNewTab').managed}
            />
          </div>
        </div>
      </Section>
      <Section title="Date and time">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Time zone"
            help="For scheduled backups and weekly maintenance windows."
            {...describe('timeZone')}
          >
            <Select {...bind('timeZone')} options={timeZoneOptions("Server's time zone")} />
          </Field>
          <Field label="Clock" {...describe('hourCycle')}>
            <Select
              {...bind('hourCycle')}
              options={[
                { value: '24h', label: '24 hours (18:30)' },
                { value: '12h', label: '12 hours (6:30 PM)' },
              ]}
            />
          </Field>
          <Field label="Week starts on" {...describe('weekStart')}>
            <Select
              {...bind('weekStart')}
              options={[
                { value: 'monday', label: 'Monday' },
                { value: 'sunday', label: 'Sunday' },
              ]}
            />
          </Field>
        </div>
      </Section>
      <Section title="Uptime history" description="Older results are deleted every hour.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Keep every check (days)" {...describe('rawHistoryDays')}>
            <NumberInput min={1} max={90} {...bindNumber('rawHistoryDays')} />
          </Field>
          <Field label="Keep hourly totals (days)" {...describe('hourlyHistoryDays')}>
            <NumberInput min={30} max={1095} {...bindNumber('hourlyHistoryDays')} />
          </Field>
        </div>
      </Section>
    </SettingsForm>
  );
}
