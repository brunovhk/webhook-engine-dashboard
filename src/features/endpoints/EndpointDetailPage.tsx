import { KeyRound, Pencil, Trash2 } from 'lucide-react';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '../../shared/ui/PageHeader';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { components } from '../../core/api/schema.gen';
import { Button } from '../../shared/ui/Button';
import { Dialog } from '../../shared/ui/Dialog';
import { FormError } from '../../shared/ui/FormError';
import { ActiveBadge, ReadOnlyBadge } from './EndpointStatus';
import { formatRateLimit } from './format';
import { LoadEndpoint } from './LoadEndpoint';
import {
  useDeleteEndpoint,
  useForgetEndpoint,
  useRotateSecret,
} from './queries';
import { RotateDialog } from './RotateDialog';
import { SecretDialog } from './SecretDialog';
import { useSecretReveal } from './useSecretReveal';

type Endpoint = components['schemas']['EndpointResponseDto'];

const READ_ONLY_NOTE = 'read-only-note';
const date = (value: string) => new Date(value).toLocaleString();

function Details({ endpoint }: { endpoint: Endpoint }) {
  const rows = [
    ['URL', <span className="break-all">{endpoint.url}</span>],
    ['Description', endpoint.description ?? 'None'],
    ['Event types', endpoint.eventTypes.join(', ')],
    ['Status', <ActiveBadge isActive={endpoint.isActive} />],
    ['Timeout', `${String(endpoint.timeoutMs)} ms`],
    ['Rate limit', formatRateLimit(endpoint)],
    ['Created', date(endpoint.createdAt)],
    ['Updated', date(endpoint.updatedAt)],
  ] as const;
  const graceEnd = endpoint.previousSecretExpiresAt;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!graceEnd) return;
    const timer = setTimeout(
      () => {
        setNow(Date.now());
      },
      Math.max(Date.parse(graceEnd) - Date.now(), 0),
    );
    return () => {
      clearTimeout(timer);
    };
  }, [graceEnd]);

  return (
    <>
      {graceEnd && Date.parse(graceEnd) > now && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          The secret was rotated. The previous one keeps signing until{' '}
          <time dateTime={graceEnd}>{date(graceEnd)}</time>.
        </p>
      )}
      <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white px-5">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-1 py-2.5 sm:grid-cols-4">
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="text-sm sm:col-span-3">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Actions({ endpoint }: { endpoint: Endpoint }) {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'rotate' | 'delete' | null>(null);
  const { secret, expectSecret, reveal, dismiss } = useSecretReveal();
  const rotate = useRotateSecret(endpoint.id, (value) => {
    setDialog(null);
    reveal(value);
  });
  const remove = useDeleteEndpoint(endpoint.id);
  const forget = useForgetEndpoint(endpoint.id);
  const readOnly = endpoint.isProtectedDemo;

  // `aria-disabled` keeps the button reachable, with the note explaining why.
  const guarded = (action: () => void) => ({
    'aria-disabled': readOnly,
    'aria-describedby': readOnly ? READ_ONLY_NOTE : undefined,
    title: readOnly ? 'Read-only demo endpoint' : undefined,
    onClick: () => {
      if (!readOnly) action();
    },
  });

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          {...guarded(() => void navigate(`/endpoints/${endpoint.id}/edit`))}
        >
          <Pencil aria-hidden="true" />
          Edit
        </Button>
        <Button
          {...guarded(() => {
            rotate.reset();
            setDialog('rotate');
          })}
        >
          <KeyRound aria-hidden="true" />
          Rotate secret
        </Button>
        <Button
          className="text-red-700"
          {...guarded(() => {
            remove.reset();
            setDialog('delete');
          })}
        >
          <Trash2 aria-hidden="true" />
          Delete
        </Button>
      </div>
      {readOnly && (
        <p id={READ_ONLY_NOTE} className="text-sm text-slate-600">
          This is a seeded demo endpoint: it is read-only, so it cannot be
          edited, rotated or deleted.
        </p>
      )}

      {dialog === 'rotate' && (
        <RotateDialog
          isPending={rotate.isPending}
          error={rotate.error}
          onConfirm={(seconds) => {
            expectSecret();
            rotate.mutate(seconds, { onError: dismiss });
          }}
          onCancel={() => {
            setDialog(null);
          }}
        />
      )}
      {dialog === 'delete' && (
        <Dialog
          title="Delete endpoint?"
          // A request on its way cannot be called off by closing.
          onClose={() => {
            if (!remove.isPending) setDialog(null);
          }}
        >
          <p className="mt-2 text-sm text-slate-600">
            It stops receiving events. Its delivery history is kept.
          </p>
          <div className="mt-3">
            <FormError error={remove.error} />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              aria-disabled={remove.isPending}
              onClick={() => {
                if (!remove.isPending) setDialog(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              aria-disabled={remove.isPending}
              onClick={() => {
                if (remove.isPending) return;
                remove.mutate(undefined, {
                  onSuccess: () => {
                    void Promise.resolve(
                      navigate('/endpoints', { replace: true }),
                    ).then(forget);
                  },
                });
              }}
            >
              <Trash2 aria-hidden="true" />
              {remove.isPending ? 'Deleting…' : 'Delete endpoint'}
            </Button>
          </div>
        </Dialog>
      )}
      {secret !== null && (
        <SecretDialog
          secret={secret}
          onDone={() => {
            dismiss();
            rotate.reset();
          }}
        />
      )}
    </>
  );
}

export function EndpointDetailPage() {
  const { id = '' } = useParams();

  return (
    <div className="space-y-4">
      <title>Endpoint · Webhook Engine</title>
      <PageHeader title="Endpoint">
        <Link
          to="/endpoints"
          className="inline-flex items-center gap-1 text-sm link"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          All endpoints
        </Link>
      </PageHeader>
      <LoadEndpoint id={id}>
        {(endpoint) => (
          <div key={endpoint.id} className="space-y-4">
            {endpoint.isProtectedDemo && <ReadOnlyBadge />}
            <Actions endpoint={endpoint} />
            <Details endpoint={endpoint} />
          </div>
        )}
      </LoadEndpoint>
    </div>
  );
}
