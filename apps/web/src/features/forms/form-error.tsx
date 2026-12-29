import { Notice } from '../../ui/feedback.tsx';

/** The summary of a failed submit, at the end of a form. */
export function FormError({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <div role="alert">
      <Notice tone="error">{message}</Notice>
    </div>
  );
}
