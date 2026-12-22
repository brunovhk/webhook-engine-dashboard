/** Placeholder until Stage 2 wires it to `GET /health`. */
export function HealthIndicator() {
  return (
    <p className="flex items-center gap-2 text-sm text-slate-600">
      <span aria-hidden="true" className="size-2 rounded-full bg-slate-400" />
      Backend status: unknown
    </p>
  );
}
