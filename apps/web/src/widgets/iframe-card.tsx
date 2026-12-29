import { CardMessage } from './card-message.tsx';
import type { WidgetProps } from './registry.ts';

export function IframeCard({ config }: WidgetProps<'iframe'>) {
  if (!config.url) return <CardMessage>Set an address in the card settings.</CardMessage>;
  // A page on our own address could reach into the dashboard if it kept its origin.
  const isOwnSite = new URL(config.url).origin === window.location.origin;
  const sandbox = ['allow-scripts', 'allow-forms', 'allow-popups', 'allow-downloads'];
  if (config.allowSameOrigin && !isOwnSite) sandbox.push('allow-same-origin');
  return (
    <iframe
      src={config.url}
      title={`Embedded page ${new URL(config.url).host}`}
      sandbox={sandbox.join(' ')}
      referrerPolicy="no-referrer"
      loading="lazy"
      className="block h-full w-full border-0 bg-white"
    />
  );
}
