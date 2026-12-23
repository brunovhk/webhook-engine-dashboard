import type { ReactNode } from 'react';

/** The frame and head every list shares; the rows are the children. */
export function DataTable({
  caption,
  columns,
  busy,
  children,
}: {
  caption: string;
  columns: readonly string[];
  /** Showing the previous rows while the next ones load. */
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      aria-busy={busy}
      className="overflow-x-auto rounded-xl border border-slate-200 bg-white aria-busy:opacity-60"
    >
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-4 py-3 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3 [&>tr]:hover:bg-brand-50/50">
          {children}
        </tbody>
      </table>
    </div>
  );
}
