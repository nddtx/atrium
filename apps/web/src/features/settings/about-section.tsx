import type { ReactNode } from 'react';
import { useBootstrap } from '../../lib/queries.ts';
import { Logo } from '../shell/logo.tsx';
import { Section } from './section.tsx';

const REPOSITORY = 'https://github.com/nddtx/atrium';

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-accent-text underline underline-offset-2"
    >
      {children}
    </a>
  );
}

export function AboutSection() {
  const { version } = useBootstrap();
  return (
    <>
      <Section title="About Atrium">
        <div className="flex items-start gap-4">
          <Logo className="size-10 shrink-0 text-accent-text" />
          <div className="space-y-2 text-sm">
            <p>
              Version <span className="font-semibold tabular-nums">{version}</span>
            </p>
            <p>
              A self-hosted homepage with uptime monitoring. Made by Nicholas D, and free to use
              under the Apache License 2.0.
            </p>
            <p className="flex flex-wrap gap-x-4 gap-y-1">
              <ExternalLink href={REPOSITORY}>Source code</ExternalLink>
              <ExternalLink href={`${REPOSITORY}/tree/main/docs`}>Documentation</ExternalLink>
              <ExternalLink href={`${REPOSITORY}/issues`}>Report a problem</ExternalLink>
            </p>
          </div>
        </div>
      </Section>
      <Section title="Credits">
        <ul className="space-y-1.5 text-sm">
          <li>
            Icons by <ExternalLink href="https://lucide.dev">Lucide</ExternalLink>,{' '}
            <ExternalLink href="https://simpleicons.org">Simple Icons</ExternalLink> and{' '}
            <ExternalLink href="https://dashboardicons.com">Dashboard Icons</ExternalLink>. Logos
            belong to their owners.
          </li>
          <li>
            Weather data by <ExternalLink href="https://open-meteo.com">Open-Meteo</ExternalLink>{' '}
            (CC BY 4.0).
          </li>
        </ul>
      </Section>
    </>
  );
}
