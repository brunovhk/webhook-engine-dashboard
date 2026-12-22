import { describe, expectTypeOf, it } from 'vitest';
import type { components, operations } from './schema.gen';

type Schemas = components['schemas'];

// Checked by `npm run typecheck`; guards the generator overrides.
describe('generated schema', () => {
  it('accepts real values for fields the backend leaves untyped', () => {
    expectTypeOf<Schemas['CreateEndpointDto']['description']>().toEqualTypeOf<
      string | null | undefined
    >();
    expectTypeOf<Schemas['UpdateEndpointDto']['rateLimitMax']>().toEqualTypeOf<
      number | null | undefined
    >();
    expectTypeOf<Schemas['CreateEventDto']['payload']>().toEqualTypeOf<
      Record<string, unknown>
    >();
  });

  it('keeps fields with a default optional in requests', () => {
    expectTypeOf<
      components['schemas']['ReplayDeadLettersDto']['limit']
    >().toEqualTypeOf<number | undefined>();
  });

  it('keeps the idempotency key optional', () => {
    type Header = operations['EventsController_create']['parameters']['header'];
    expectTypeOf<NonNullable<Header>>().toEqualTypeOf<{
      'Idempotency-Key'?: string;
    }>();
  });
});
