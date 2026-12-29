import clsx from 'clsx';
import { useState } from 'react';

interface AppIconProps {
  /** An icon reference such as "lucide:house". See iconSchema in the shared package. */
  icon: string;
  /** Supplies the first letter if there is no icon, or if it cannot be loaded. */
  name: string;
  className?: string;
}

function iconUrl(icon: string): string {
  const separator = icon.indexOf(':');
  return `/api/icons/${icon.slice(0, separator)}/${icon.slice(separator + 1)}`;
}

/** Shows any icon reference. Always decorative: the name has to be next to it, or in a label. */
export function AppIcon({ icon, name, className }: AppIconProps) {
  const [failed, setFailed] = useState('');
  const classes = clsx('shrink-0', className ?? 'size-6');

  if (/^(lucide|si):/.test(icon)) {
    const style = { '--icon': `url("${iconUrl(icon)}")` } as React.CSSProperties;
    return <span aria-hidden className={clsx('mask-icon', classes)} style={style} />;
  }
  if (/^(di|upload|https?):/.test(icon) && failed !== icon) {
    return (
      <img
        src={icon.startsWith('http') ? icon : iconUrl(icon)}
        alt=""
        loading="lazy"
        draggable={false}
        onError={() => setFailed(icon)}
        className={clsx('object-contain', classes)}
      />
    );
  }
  const text = icon && !icon.includes(':') ? icon : ([...name][0] ?? '?').toUpperCase();
  return (
    <span
      aria-hidden
      className={clsx(
        'inline-flex items-center justify-center rounded-md font-semibold text-sm leading-none',
        text !== icon && 'bg-raised text-muted',
        classes,
      )}
    >
      {text}
    </span>
  );
}
