import { PageHeader } from '../../shared/ui/PageHeader';
import { Panel } from '../../shared/ui/Panel';
import { CodeXml, Send, ShieldCheck } from 'lucide-react';
import { CopyButton } from '../../shared/ui/CopyButton';
import { SendEventForm } from './SendEventForm';
import { SignatureVerifier } from './SignatureVerifier';
import snippet from './verify-webhook.snippet.txt?raw';

export function PlaygroundPage() {
  return (
    <div className="space-y-4">
      <title>Playground · Webhook Engine</title>
      <PageHeader
        title="Playground"
        description="Send a test event and check what a consumer would receive."
      />
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel title="Send a test event" icon={Send}>
          <SendEventForm />
        </Panel>
        <Panel title="Verify a signature" icon={ShieldCheck}>
          <SignatureVerifier />
        </Panel>
      </div>
      <Panel
        title="Verify deliveries in your code (Node.js / TypeScript)"
        icon={CodeXml}
      >
        <CopyButton text={snippet} label="Copy snippet" />
        <pre
          tabIndex={0}
          className="mt-3 overflow-x-auto rounded-md bg-ink-950 p-4 text-xs text-slate-100"
        >
          <code>{snippet}</code>
        </pre>
      </Panel>
    </div>
  );
}
