import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { components } from '../../core/api/schema.gen';
import { RequireSession } from '../../shared/ui/RequireSession';
import { EndpointFields } from './EndpointFields';
import { toFormValues, toUpdateBody } from './form';
import { LoadEndpoint } from './LoadEndpoint';
import { useUpdateEndpoint } from './queries';

type Endpoint = components['schemas']['EndpointResponseDto'];

function EditEndpoint({ endpoint }: { endpoint: Endpoint }) {
  const navigate = useNavigate();
  const update = useUpdateEndpoint(endpoint.id);
  // Changes are measured against what the form started with: a refetch must
  // not turn untouched fields into edits that undo someone else's.
  const [initial] = useState(endpoint);
  const detail = `/endpoints/${endpoint.id}`;

  if (endpoint.isProtectedDemo) {
    return (
      <p className="text-sm text-slate-600">
        This demo endpoint is read-only.{' '}
        <Link to={detail} className="underline">
          Back to the endpoint
        </Link>
      </p>
    );
  }

  return (
    <EndpointFields
      defaultValues={toFormValues(initial)}
      submitLabel="Save changes"
      isPending={update.isPending}
      error={update.error}
      onSubmit={(values) => {
        const body = toUpdateBody(values, initial);
        if (Object.keys(body).length === 0) {
          void navigate(detail);
          return;
        }
        update.mutate(body, { onSuccess: () => void navigate(detail) });
      }}
    />
  );
}

export function EditEndpointPage() {
  const { id = '' } = useParams();

  return (
    <div className="space-y-4">
      <title>Edit endpoint · Webhook Engine</title>
      <h1 className="text-2xl font-semibold tracking-tight">Edit endpoint</h1>
      <RequireSession>
        <LoadEndpoint key={id} id={id} fresh>
          {(endpoint) => <EditEndpoint key={endpoint.id} endpoint={endpoint} />}
        </LoadEndpoint>
      </RequireSession>
    </div>
  );
}
