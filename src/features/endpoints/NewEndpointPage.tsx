import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { RequireSession } from '../../shared/ui/RequireSession';
import { EndpointFields } from './EndpointFields';
import { toCreateBody, toFormValues } from './form';
import { useCreateEndpoint } from './queries';
import { SecretDialog } from './SecretDialog';
import { useSecretReveal } from './useSecretReveal';

function CreateEndpoint() {
  const navigate = useNavigate();
  const { secret, reveal, dismiss } = useSecretReveal();
  const createdId = useRef('');
  const create = useCreateEndpoint((value, id) => {
    createdId.current = id;
    reveal(value);
  });

  return (
    <>
      <EndpointFields
        defaultValues={toFormValues()}
        submitLabel="Create endpoint"
        // A second submit would create a second endpoint.
        isPending={create.isPending || create.isSuccess}
        error={create.error}
        onSubmit={(values) => {
          create.mutate(toCreateBody(values));
        }}
      />
      {secret !== null && (
        <SecretDialog
          secret={secret}
          onDone={() => {
            dismiss();
            // Drop the mutation result along with the dialog.
            create.reset();
            void navigate(`/endpoints/${createdId.current}`);
          }}
        />
      )}
    </>
  );
}

export function NewEndpointPage() {
  return (
    <div className="space-y-4">
      <title>New endpoint · Webhook Engine</title>
      <h1 className="text-2xl font-semibold tracking-tight">New endpoint</h1>
      <RequireSession>
        <CreateEndpoint />
      </RequireSession>
    </div>
  );
}
