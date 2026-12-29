import type { SettingsView } from '@atrium/shared';
import { useEffect } from 'react';
import { useBootstrap } from '../../lib/queries.ts';
import { applyAppearance } from '../../lib/theme.ts';
import { Field, NumberInput, Select, TextArea, TextInput } from '../../ui/field.tsx';
import { Section } from './section.tsx';
import { SettingsForm, useSettingsForm, WithSettings } from './settings-form.tsx';

const accents = ['#2b66d9', '#0f7f86', '#2e7d4f', '#a35a00', '#c2415c', '#7a4fc4', '#4b5a6b'];

export function AppearanceSection() {
  return <WithSettings>{(view) => <AppearanceForm view={view} />}</WithSettings>;
}

interface ColorInputProps {
  value: string;
  onChange: (value: string) => void;
}

function ColorInput({ value, onChange, ...props }: ColorInputProps) {
  return (
    <TextInput
      type="color"
      className="h-9.5 max-w-24 p-1"
      value={value}
      onChange={onChange}
      {...props}
    />
  );
}

function AppearanceForm({ view }: { view: SettingsView }) {
  const saved = useBootstrap().appearance;
  const { form, values, bind, bindNumber, describe } = useSettingsForm('appearance', view);
  const accent = describe('accent');

  // Unsaved choices are visible right away. Leaving the page goes back to the saved ones.
  useEffect(() => applyAppearance({ ...saved, ...form.values }), [saved, form.values]);
  useEffect(() => () => applyAppearance(saved), [saved]);

  return (
    <SettingsForm form={form}>
      <Section title="Theme">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Site theme"
            help="Visitors can choose their own with the button at the top."
            {...describe('theme')}
          >
            <Select
              {...bind('theme')}
              options={[
                { value: 'system', label: "Like the visitor's device" },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
          </Field>
          <Field label="Font" {...describe('font')}>
            <Select
              {...bind('font')}
              options={[
                { value: 'hanken', label: 'Hanken Grotesk' },
                { value: 'inter', label: 'Inter' },
                { value: 'serif', label: 'Source Serif' },
                { value: 'mono', label: 'JetBrains Mono' },
                { value: 'system', label: 'System font' },
              ]}
            />
          </Field>
          <Field label="Density" {...describe('density')}>
            <Select
              {...bind('density')}
              options={[
                { value: 'comfortable', label: 'Comfortable' },
                { value: 'compact', label: 'Compact' },
              ]}
            />
          </Field>
          <Field
            label="Accent color"
            help="Text in this color is adjusted so it stays readable."
            {...accent}
          >
            <div className="flex flex-wrap items-center gap-2">
              <ColorInput {...bind('accent')} />
              {accents.map((color) => (
                <button
                  key={color}
                  type="button"
                  disabled={accent.managed}
                  aria-label={`Use ${color}`}
                  title={color}
                  onClick={() => form.set('accent', color)}
                  className="size-7 rounded-full border border-line-strong disabled:opacity-50"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </Field>
        </div>
      </Section>
      <Section title="Background">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type" className="sm:col-span-2" {...describe('backgroundType')}>
            <Select
              {...bind('backgroundType')}
              options={[
                { value: 'default', label: 'Follow the theme' },
                { value: 'solid', label: 'One color' },
                { value: 'gradient', label: 'Gradient' },
                { value: 'image', label: 'Image' },
              ]}
            />
          </Field>
          {values.backgroundType === 'solid' && (
            <Field label="Color" {...describe('backgroundColor')}>
              <ColorInput {...bind('backgroundColor')} />
            </Field>
          )}
          {values.backgroundType === 'gradient' && (
            <>
              <Field label="From" {...describe('gradientFrom')}>
                <ColorInput {...bind('gradientFrom')} />
              </Field>
              <Field label="To" {...describe('gradientTo')}>
                <ColorInput {...bind('gradientTo')} />
              </Field>
              <Field label="Angle (degrees)" {...describe('gradientAngle')}>
                <NumberInput min={0} max={360} {...bindNumber('gradientAngle')} />
              </Field>
            </>
          )}
          {values.backgroundType === 'image' && (
            <>
              <Field label="Image address" {...describe('backgroundImage')}>
                <TextInput
                  type="url"
                  placeholder="https://example.com/picture.jpg"
                  {...bind('backgroundImage')}
                />
              </Field>
              <Field
                label="Dim image (%)"
                help="Keeps text next to the cards readable."
                {...describe('backgroundDim')}
              >
                <NumberInput min={0} max={90} {...bindNumber('backgroundDim')} />
              </Field>
            </>
          )}
        </div>
      </Section>
      <Section title="Cards">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Opacity (%)" {...describe('cardOpacity')}>
            <NumberInput min={20} max={100} {...bindNumber('cardOpacity')} />
          </Field>
          <Field
            label="Blur behind cards (pixels)"
            help="Only visible when cards are see-through."
            {...describe('cardBlur')}
          >
            <NumberInput min={0} max={40} {...bindNumber('cardBlur')} />
          </Field>
        </div>
      </Section>
      <Section
        title="Custom CSS"
        description="For anything the options above do not cover. External files are blocked. Save to see the result."
      >
        <Field label="CSS" {...describe('customCss')}>
          <TextArea
            {...bind('customCss')}
            rows={10}
            spellCheck={false}
            placeholder={'.card {\n  border-radius: 4px;\n}'}
            className="font-mono text-sm"
          />
        </Field>
      </Section>
    </SettingsForm>
  );
}
