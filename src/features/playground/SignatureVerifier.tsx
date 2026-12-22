import { ShieldCheck, WandSparkles } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../shared/ui/Button';
import { Field } from '../../shared/ui/Field';
import {
  hasWebCrypto,
  randomHex,
  sign,
  TOLERANCE_SECONDS,
  verifySignature,
  type VerifyResult,
} from './signature';

const schema = z.object({
  secret: z.string().trim().min(1, 'Enter the signing secret'),
  // Signed byte for byte, so never trimmed.
  body: z.string().min(1, 'Enter the raw body'),
  header: z.string().trim().min(1, 'Enter the X-Webhook-Signature header'),
  timestamp: z.string(),
});

type Values = z.infer<typeof schema>;

const SAMPLE_BODY =
  '{"id":"evt_sample","type":"order.created","createdAt":"2026-01-15T12:00:00.000Z","data":{"orderId":"ord_123"}}';

const nowSeconds = () => Math.floor(Date.now() / 1000);

const describeAge = (seconds: number) =>
  seconds < 0
    ? `${String(-seconds)} s in the future`
    : `${String(seconds)} s old`;

function Verdict({ result }: { result: VerifyResult }) {
  if (result.kind === 'malformed') {
    return (
      <p className="text-sm text-red-700">
        Malformed header. Expected <code>t=&lt;unix&gt;,v1=&lt;hex&gt;</code>.
      </p>
    );
  }
  const checks = [
    {
      ok: result.signatureMatches,
      text: result.signatureMatches
        ? 'Signature matches.'
        : 'Signature does not match this secret and body.',
    },
    {
      ok: result.isFresh,
      text: result.isFresh
        ? 'Timestamp is within tolerance.'
        : `Timestamp is outside the ${String(TOLERANCE_SECONDS)} s tolerance (${describeAge(result.ageSeconds)}): a consumer should reject it.`,
    },
    ...(result.timestampMatches === null
      ? []
      : [
          {
            ok: result.timestampMatches,
            text: result.timestampMatches
              ? 'X-Webhook-Timestamp agrees with the signature.'
              : 'X-Webhook-Timestamp differs from t in the signature.',
          },
        ]),
  ];

  return (
    <ul className="space-y-1 text-sm">
      {checks.map(({ ok, text }) => (
        <li key={text} className={ok ? 'text-green-800' : 'text-red-700'}>
          <span aria-hidden="true">{ok ? '✓ ' : '✗ '}</span>
          {text}
        </li>
      ))}
    </ul>
  );
}

export function SignatureVerifier() {
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { secret: '', body: '', header: '', timestamp: '' },
  });

  // A verdict describes the inputs it was computed from, and no others.
  const inputs = useWatch({ control });
  const [checked, setChecked] = useState('');
  const isCurrent = checked === JSON.stringify(inputs);

  if (!hasWebCrypto()) {
    return (
      <p className="text-sm text-slate-600">
        The browser only offers Web Crypto over HTTPS or on localhost, so
        signatures cannot be verified on this address.
      </p>
    );
  }

  const fillSample = async () => {
    const secret = `whsec_${randomHex(32)}`;
    const timestamp = nowSeconds();
    reset({
      secret,
      body: SAMPLE_BODY,
      header: `t=${String(timestamp)},v1=${await sign(secret, timestamp, SAMPLE_BODY)}`,
      timestamp: String(timestamp),
    });
    setResult(null);
  };

  const verify = handleSubmit(async (values) => {
    setResult(
      await verifySignature({
        secret: values.secret,
        body: values.body,
        header: values.header,
        timestampHeader: values.timestamp,
        nowSeconds: nowSeconds(),
      }),
    );
    setChecked(JSON.stringify(inputs));
  });

  return (
    <form
      noValidate
      autoComplete="off"
      className="space-y-4"
      onSubmit={(event) => void verify(event)}
    >
      <p className="text-sm text-slate-600">
        Everything stays in your browser: nothing here is sent or stored.
      </p>
      <Field label="Signing secret" error={errors.secret?.message}>
        {(props) => (
          <input
            type={showSecret ? 'text' : 'password'}
            {...props}
            {...register('secret')}
          />
        )}
      </Field>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={showSecret}
          onChange={(event) => {
            setShowSecret(event.target.checked);
          }}
        />
        Show secret
      </label>
      <Field
        label="Raw body"
        hint="Exactly as received. Re-formatted JSON has a different signature; text boxes turn CRLF into LF."
        error={errors.body?.message}
      >
        {(props) => (
          <textarea
            rows={5}
            spellCheck={false}
            {...props}
            {...register('body')}
          />
        )}
      </Field>
      <Field label="X-Webhook-Signature" error={errors.header?.message}>
        {(props) => <input {...props} {...register('header')} />}
      </Field>
      <Field label="X-Webhook-Timestamp (optional)">
        {(props) => <input {...props} {...register('timestamp')} />}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary">
          <ShieldCheck aria-hidden="true" />
          Verify signature
        </Button>
        <Button onClick={() => void fillSample()}>
          <WandSparkles aria-hidden="true" />
          Fill with a sample
        </Button>
      </div>
      <div role="status">
        {result && isCurrent && <Verdict result={result} />}
      </div>
    </form>
  );
}
