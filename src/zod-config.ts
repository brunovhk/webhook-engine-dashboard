import { z } from 'zod';

// Zod probes for `eval` to build faster parsers. The Content-Security-Policy of
// the production image forbids it, and the probe alone is reported as a
// violation. Imported before any module that defines a schema.
z.config({ jitless: true });
