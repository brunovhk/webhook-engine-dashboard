import type { ReactNode } from 'react';
import { CopyButton } from '../../shared/ui/CopyButton';
import { RequireSession } from '../../shared/ui/RequireSession';
import { SendEventForm } from './SendEventForm';
import { SignatureVerifier } from './SignatureVerifier';
import snippet from './verify-webhook.snippet.txt?raw';

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-4">
      <h2 className="mb-3 text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function PlaygroundPage() {
  return (
    <div className="space-y-4">
      <title>Playground · Webhook Engine</title>
      <h1 className="text-2xl font-semibold tracking-tight">Playground</h1>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel title="Send a test event">
          <RequireSession>
            <SendEventForm />
          </RequireSession>
        </Panel>
        <Panel title="Verify a signature">
          <SignatureVerifier />
        </Panel>
      </div>
      <Panel title="Verify deliveries in your code (Node.js / TypeScript)">
        <CopyButton text={snippet} label="Copy snippet" />
        <pre
          tabIndex={0}
          className="mt-3 overflow-x-auto rounded-md bg-slate-900 p-3 text-xs text-slate-100"
        >
          <code>{snippet}</code>
        </pre>
      </Panel>
    </div>
  );
}
