// @vitest-environment node
import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { sign, verifySignature } from '../src/features/playground/signature';

const snippet = readFileSync(
  new URL(
    '../src/features/playground/verify-webhook.snippet.txt',
    import.meta.url,
  ),
  'utf8',
);

const secret = `whsec_${globalThis.crypto.randomUUID()}`;
const body = '{"id":"evt_1","data":{"note":"café ✓"}}';
const now = Math.floor(Date.now() / 1000);

/** The backend's algorithm, written independently with Node. */
const hmac = (key: string, timestamp: number, payload: string) =>
  createHmac('sha256', key)
    .update(`${String(timestamp)}.${payload}`)
    .digest('hex');

const header = (timestamp: number, ...keys: string[]) =>
  [
    `t=${String(timestamp)}`,
    ...keys.map((key) => `v1=${hmac(key, timestamp, body)}`),
  ].join(',');

const check = (value: string, overrides: { body?: string } = {}) =>
  verifySignature({
    secret,
    body,
    header: value,
    nowSeconds: now,
    ...overrides,
  });

describe('signature verification', () => {
  it('signs as the backend does', async () => {
    expect(await sign(secret, now, body)).toBe(hmac(secret, now, body));
  });

  it('accepts a fresh delivery', async () => {
    expect(await check(header(now, secret))).toMatchObject({
      signatureMatches: true,
      isFresh: true,
      timestampMatches: null,
    });
  });

  it('accepts either signature while rotating', async () => {
    expect(await check(header(now, 'another-key', secret))).toMatchObject({
      signatureMatches: true,
    });
  });

  it('rejects a changed body', async () => {
    expect(
      await check(header(now, secret), { body: `${body} ` }),
    ).toMatchObject({ signatureMatches: false });
  });

  it.each([
    [now - 301, false],
    [now - 300, true],
    [now + 300, true],
    [now + 301, false],
  ])('judges the age of t=%i apart from the signature', async (t, isFresh) => {
    expect(await check(header(t, secret))).toMatchObject({
      signatureMatches: true,
      isFresh,
    });
  });

  it('compares the timestamp header when given', async () => {
    const input = {
      secret,
      body,
      header: header(now, secret),
      nowSeconds: now,
    };

    expect(
      await verifySignature({ ...input, timestampHeader: String(now) }),
    ).toMatchObject({ timestampMatches: true });
    expect(
      await verifySignature({ ...input, timestampHeader: '1' }),
    ).toMatchObject({ timestampMatches: false });
  });

  it.each(['nonsense', 't=abc,v1=00', `t=${String(now)}`, 'v1=00'])(
    'calls %s malformed',
    async (value) => {
      expect(await check(value)).toEqual({ kind: 'malformed' });
    },
  );

  it.each(['abcd', 'z'.repeat(64)])('does not match v1=%s', async (value) => {
    expect(await check(`t=${String(now)},v1=${value}`)).toMatchObject({
      signatureMatches: false,
    });
  });
});

describe('copyable snippet', () => {
  const exports: {
    verifyWebhook?: (raw: string, value: string, key: string) => boolean;
  } = {};
  const { outputText } = ts.transpileModule(snippet, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  runInContext(
    outputText,
    createContext({
      exports,
      require: () => ({ createHmac, timingSafeEqual }),
      Buffer,
    }),
  );

  it('accepts what the engine signs and rejects the rest', () => {
    const verify = exports.verifyWebhook;

    expect(verify?.(body, header(now, secret), secret)).toBe(true);
    expect(verify?.(body, header(now, 'another-key'), secret)).toBe(false);
    expect(verify?.(body, header(now - 3600, secret), secret)).toBe(false);
  });
});
