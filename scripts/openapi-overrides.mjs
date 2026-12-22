// The backend's Swagger metadata declares a few fields as a bare
// `type: object`, which would generate `Record<string, never>` and reject every
// real value. The fixes below mirror the backend DTOs and are applied only while
// generating types: the committed snapshot stays exactly as served.
const string = { type: 'string' };
const number = { type: 'number' };
const jsonObject = { type: 'object', additionalProperties: true };

const endpointInput = {
  description: string,
  rateLimitMax: number,
  rateLimitWindowMs: number,
};

export const overrides = {
  CreateEndpointDto: endpointInput,
  UpdateEndpointDto: endpointInput,
  CreateEventDto: { payload: jsonObject },
  EventDto: { payload: jsonObject },
  EventListItemDto: { payload: jsonObject },
};

const isBareObject = (schema) =>
  schema.type === 'object' &&
  !['properties', 'additionalProperties', 'allOf', 'oneOf', 'anyOf'].some(
    (key) => key in schema,
  );

// Nest derives a second, required header from the handler's
// `@Headers('idempotency-key')`, next to the documented optional one.
function dropDerivedIdempotencyHeader(document) {
  const post = document.paths?.['/events']?.post;
  if (!post?.parameters) return;
  post.parameters = post.parameters.filter(
    (parameter) => parameter.name !== 'idempotency-key',
  );
}

/** Returns a fixed copy, failing on any bare object without a known override. */
export function applyOverrides(document) {
  const copy = structuredClone(document);
  const schemas = copy.components?.schemas ?? {};
  dropDerivedIdempotencyHeader(copy);

  for (const [name, schema] of Object.entries(schemas)) {
    for (const [field, property] of Object.entries(schema.properties ?? {})) {
      if (!isBareObject(property)) continue;

      const override = overrides[name]?.[field];
      if (!override) {
        throw new Error(
          `${name}.${field} is an untyped object: add it to openapi-overrides.mjs`,
        );
      }
      // Keeps `nullable` and the other annotations of the served schema.
      schema.properties[field] = { ...property, ...override };
    }
  }
  return copy;
}
