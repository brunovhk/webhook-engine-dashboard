/*
 * The backend's signature scheme, in the browser with Web Crypto:
 * `t=<unix>,v1=<hex>` where the HMAC-SHA256 covers `<t>.<raw body>`.
 */
export const TOLERANCE_SECONDS = 300;

const HMAC = { name: 'HMAC', hash: 'SHA-256' } as const;
const encoder = new TextEncoder();

/** Web Crypto exists only on HTTPS and localhost. */
export const hasWebCrypto = (): boolean =>
  typeof globalThis.crypto.subtle === 'object';

const importKey = (secret: string, usage: 'sign' | 'verify') =>
  crypto.subtle.importKey('raw', encoder.encode(secret), HMAC, false, [usage]);

export const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

export async function sign(
  secret: string,
  timestamp: number,
  body: string,
): Promise<string> {
  const signature = await crypto.subtle.sign(
    'HMAC',
    await importKey(secret, 'sign'),
    encoder.encode(`${String(timestamp)}.${body}`),
  );
  return toHex(new Uint8Array(signature));
}

export function parseSignatureHeader(header: string) {
  const parts = header.trim().split(',');
  const timestamp = parts.find((part) => part.startsWith('t='))?.slice(2);
  const signatures = parts
    .filter((part) => part.startsWith('v1='))
    .map((part) => part.slice(3));

  if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) {
    return null;
  }
  return { timestamp: Number(timestamp), signatures };
}

function fromHex(hex: string) {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  return Uint8Array.from({ length: 32 }, (_, index) =>
    Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16),
  );
}

export interface VerifyInput {
  secret: string;
  body: string;
  header: string;
  /** The `X-Webhook-Timestamp` header, when the visitor has it. */
  timestampHeader?: string;
  nowSeconds: number;
}

export type VerifyResult =
  | { kind: 'malformed' }
  | {
      kind: 'checked';
      signatureMatches: boolean;
      ageSeconds: number;
      isFresh: boolean;
      /** `null` when no timestamp header was given. */
      timestampMatches: boolean | null;
    };

export async function verifySignature({
  secret,
  body,
  header,
  timestampHeader = '',
  nowSeconds,
}: VerifyInput): Promise<VerifyResult> {
  const parsed = parseSignatureHeader(header);
  if (!parsed) return { kind: 'malformed' };

  const key = await importKey(secret, 'verify');
  const data = encoder.encode(`${String(parsed.timestamp)}.${body}`);
  let signatureMatches = false;
  for (const candidate of parsed.signatures) {
    const bytes = fromHex(candidate);
    // `verify` compares in constant time.
    if (bytes && (await crypto.subtle.verify('HMAC', key, bytes, data))) {
      signatureMatches = true;
    }
  }

  const ageSeconds = nowSeconds - parsed.timestamp;
  const given = timestampHeader.trim();
  return {
    kind: 'checked',
    signatureMatches,
    ageSeconds,
    isFresh: Math.abs(ageSeconds) <= TOLERANCE_SECONDS,
    timestampMatches: given ? given === String(parsed.timestamp) : null,
  };
}

/** Unlike `randomUUID`, available on insecure origins too. */
export const randomHex = (bytes: number): string =>
  toHex(crypto.getRandomValues(new Uint8Array(bytes)));
