import { describe, expectTypeOf, it } from 'vitest';
import type { components } from './schema.gen';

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
});
