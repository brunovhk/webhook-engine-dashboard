import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from './Button';

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);

  const copy = async () => {
    try {
      // Throws too where the clipboard API does not exist (insecure origin).
      await navigator.clipboard.writeText(text);
      setResult('copied');
    } catch {
      setResult('failed');
    }
  };

  return (
    <span className="inline-flex items-center gap-2">
      <Button onClick={() => void copy()}>
        {result === 'copied' ? (
          <Check aria-hidden="true" />
        ) : (
          <Copy aria-hidden="true" />
        )}
        {label}
      </Button>
      <span role="status" className="text-sm text-slate-600">
        {result === 'copied' && 'Copied.'}
        {result === 'failed' && 'Could not copy. Select the text instead.'}
      </span>
    </span>
  );
}
