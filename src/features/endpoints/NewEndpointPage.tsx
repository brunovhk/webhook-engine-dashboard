import { PageHeader } from '../../shared/ui/PageHeader';
import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { EndpointFields } from './EndpointFields';
import { toCreateBody, toFormValues } from './form';
import { useCreateEndpoint } from './queries';
import { SecretDialog } from './SecretDialog';
import { useSecretReveal } from './useSecretReveal';

function CreateEndpoint() {
  const navigate = useNavigate();
  const { secret, expectSecret, reveal, dismiss } = useSecretReveal();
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
        isPending={create.isPending}
        // A second submit would create a second endpoint.
        isDone={create.isSuccess}
        error={create.error}
        onSubmit={(values) => {
          expectSecret();
          create.mutate(toCreateBody(values), { onError: dismiss });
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
      <PageHeader
        title="New endpoint"
        description="The signing secret is shown once, right after creating it."
      />
      <CreateEndpoint />
    </div>
  );
}
