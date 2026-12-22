import { ApiError } from '../../core/http/api-error';

/** The failure of a submitted request, with every message the backend sent. */
export function FormError({ error }: { error: Error | null }) {
  if (!error) return null;
  // Anything but an answer of the backend: offline, a timeout, a lost reply.
  const messages =
    error instanceof ApiError
      ? error.messages
      : [
          'Could not reach the backend. The request may or may not have been applied.',
        ];

  return (
    <div
      role="alert"
      className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
    >
      {messages.map((message) => (
        <p key={message}>{message}</p>
      ))}
    </div>
  );
}
