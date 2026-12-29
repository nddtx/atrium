import { Component, type ReactNode } from 'react';
import { Button } from './button.tsx';
import { Notice } from './feedback.tsx';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Shown instead of the full-page message, for example inside a card. */
  fallback?: ReactNode;
}

/** Keeps an error in one part of the screen from blanking the rest. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, { error: Error | null }> {
  override state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override render() {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;
    return (
      <div className="mx-auto flex max-w-md flex-col gap-4 px-4 py-16">
        <Notice tone="error" title="The page could not be shown">
          {this.state.error.message}
        </Notice>
        <Button onClick={() => window.location.reload()}>Try again</Button>
      </div>
    );
  }
}
