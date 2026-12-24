import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const DEFAULT_PAGE_SIZE_OPTIONS = [5, 10, 20, 50] as const;

export function usePagination<T>(
  items: readonly T[],
  defaultPageSize = 10,
  resetKey = ''
) {
  const [pageSize, setPageSizeState] = useState<number>(defaultPageSize);
  const [page, setPageState] = useState<number>(1);

  useEffect(() => {
    setPageState(1);
  }, [resetKey]);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);

  useEffect(() => {
    if (page !== currentPage) {
      setPageState(currentPage);
    }
  }, [page, currentPage]);

  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, currentPage, pageSize]);

  const setPage = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, Math.floor(nextPage)), totalPages);
    setPageState(clamped);
  };

  const setPageSize = (nextSize: number) => {
    if (!Number.isFinite(nextSize) || nextSize < 1) return;
    setPageSizeState(Math.floor(nextSize));
    setPageState(1);
  };

  return {
    currentPage,
    pageSize,
    totalItems,
    totalPages,
    paginatedItems,
    setPage,
    setPageSize,
  };
}

function buildPageSlots(
  currentPage: number,
  totalPages: number
): Array<number | 'ellipsis-left' | 'ellipsis-right'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const slots: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];
  const windowStart = Math.max(2, currentPage - 1);
  const windowEnd = Math.min(totalPages - 1, currentPage + 1);

  if (windowStart > 2) {
    slots.push('ellipsis-left');
  }
  for (let p = windowStart; p <= windowEnd; p += 1) {
    slots.push(p);
  }
  if (windowEnd < totalPages - 1) {
    slots.push('ellipsis-right');
  }
  slots.push(totalPages);
  return slots;
}

interface PaginationControlsProps {
  currentPage: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  itemLabel?: string;
  pageSizeOptions?: readonly number[];
  className?: string;
}

export function PaginationControls({
  currentPage,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'records',
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  className = '',
}: PaginationControlsProps) {
  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);
  const slots = buildPageSlots(safePage, totalPages);

  return (
    <div
      className={`flex flex-col gap-3 rounded-b-xl border-t border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="tabular-nums">
          Showing{' '}
          <span className="font-semibold text-slate-900">{startItem}</span>–
          <span className="font-semibold text-slate-900">{endItem}</span> of{' '}
          <span className="font-semibold text-slate-900">{totalItems}</span>{' '}
          {itemLabel}
        </p>
        <label className="inline-flex items-center gap-1.5 text-slate-600">
          <span>Rows</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label={`Rows per page for ${itemLabel}`}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 tabular-nums focus:border-emerald-800 focus:outline-none"
          >
            {pageSizeOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      </div>

      <nav
        aria-label={`Pagination for ${itemLabel}`}
        className="flex flex-wrap items-center gap-1"
      >
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Previous page"
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Prev</span>
        </button>

        {slots.map((slot) =>
          typeof slot === 'number' ? (
            <button
              key={slot}
              type="button"
              onClick={() => onPageChange(slot)}
              aria-current={slot === safePage ? 'page' : undefined}
              className={`min-w-[30px] rounded-md border px-2 py-1.5 text-center text-xs font-medium tabular-nums transition-colors ${
                slot === safePage
                  ? 'border-emerald-800 bg-emerald-800 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {slot}
            </button>
          ) : (
            <span
              key={slot}
              aria-hidden="true"
              className="px-1.5 py-1 text-xs text-slate-400 select-none"
            >
              …
            </span>
          )
        )}

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label="Next page"
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </nav>
    </div>
  );
}
