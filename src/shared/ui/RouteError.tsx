export function RouteError() {
  return (
    <div role="alert" className="p-6">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-slate-600">
        This page failed to render. Reload to try again.
      </p>
    </div>
  );
}
