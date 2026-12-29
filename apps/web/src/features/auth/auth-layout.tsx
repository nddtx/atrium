import type { ReactNode } from 'react';
import { useBootstrap } from '../../lib/queries.ts';
import { Logo } from '../shell/logo.tsx';

interface AuthLayoutProps {
  title: string;
  description: string;
  children: ReactNode;
}

export function AuthLayout({ title, description, children }: AuthLayoutProps) {
  const { general } = useBootstrap();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-2.5 text-lg">
        <Logo className="size-7 text-accent-text" />
        <span className="font-semibold">{general.siteTitle}</span>
      </div>
      <div className="card p-6">
        <h1 className="font-semibold text-2xl leading-tight">{title}</h1>
        <p className="mt-1.5 mb-5 text-muted">{description}</p>
        {children}
      </div>
    </main>
  );
}
