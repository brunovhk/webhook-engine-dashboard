import { Button } from './Button';

export function RouteError() {
  return (
    <div role="alert" className="space-y-3 p-6">
      <title>Something went wrong · Webhook Engine</title>
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="text-slate-600">
        This page failed to load or render. Reload to try again.
      </p>
      {/* Also fetches a new build, when this one's files are gone. */}
      <Button
        onClick={() => {
          window.location.reload();
        }}
      >
        Reload
      </Button>
    </div>
  );
}
