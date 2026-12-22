import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';
import { EmptyState } from './feedback';

interface PaginationProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, totalPages, onChange }: PaginationProps) {
  if (totalPages <= 1) return null;

  // `aria-disabled` keeps the focus when the last page is reached.
  return (
    <nav aria-label="Pagination" className="flex items-center gap-3">
      <Button
        aria-disabled={page <= 1}
        onClick={() => {
          if (page > 1) onChange(page - 1);
        }}
      >
        <ChevronLeft aria-hidden="true" />
        Previous
      </Button>
      <span className="text-sm text-slate-600">
        Page {page} of {totalPages}
      </span>
      <Button
        aria-disabled={page >= totalPages}
        onClick={() => {
          if (page < totalPages) onChange(page + 1);
        }}
      >
        Next
        <ChevronRight aria-hidden="true" />
      </Button>
    </nav>
  );
}

/** A page without rows: there is nothing at all, or the page is past the end. */
export function EmptyPage({
  total,
  message,
  onFirstPage,
}: {
  total: number;
  message: string;
  onFirstPage: () => void;
}) {
  if (total === 0) return <EmptyState message={message} />;

  return (
    <div className="text-center">
      <EmptyState message="There is nothing on this page." />
      <Button onClick={onFirstPage}>First page</Button>
    </div>
  );
}
