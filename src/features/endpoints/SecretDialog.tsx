import { Check } from 'lucide-react';
import { Button } from '../../shared/ui/Button';
import { CopyButton } from '../../shared/ui/CopyButton';
import { Dialog } from '../../shared/ui/Dialog';

interface SecretDialogProps {
  secret: string;
  onDone: () => void;
}

export function SecretDialog({ secret, onDone }: SecretDialogProps) {
  return (
    // Closing any other way, such as Escape, is ignored while open.
    <Dialog title="Signing secret" onClose={() => undefined}>
      <p className="mt-2 text-sm text-amber-800">
        Copy it now. This secret will not be shown again.
      </p>
      <code className="mt-3 block rounded-md bg-slate-100 p-3 text-sm break-all select-all">
        {secret}
      </code>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <CopyButton text={secret} label="Copy secret" />
        <Button variant="primary" onClick={onDone}>
          <Check aria-hidden="true" />I have saved it
        </Button>
      </div>
    </Dialog>
  );
}
