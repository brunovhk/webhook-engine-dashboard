/** A whole area that is waiting for something. */
export function PageStatus({ message }: { message: string }) {
  return (
    <p role="status" className="py-10 text-center text-sm text-slate-600">
      {message}
    </p>
  );
}
