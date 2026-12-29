const zones = Intl.supportedValuesOf('timeZone').map((zone) => ({
  value: zone,
  label: zone.replaceAll('_', ' '),
}));

/** Options for a time zone select. The empty value stands for a default, described by `label`. */
export const timeZoneOptions = (label: string) => [{ value: '', label }, ...zones];
