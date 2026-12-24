import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, type LucideIcon } from 'lucide-react';

export interface StatusDropdownOption<T extends string = string> {
  value: T;
  label: string;
  icon: LucideIcon;
  count?: number;
}

interface StatusDropdownProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: StatusDropdownOption<T>[];
  ariaLabel?: string;
  prefixLabel?: string;
  className?: string;
}

export function StatusDropdown<T extends string = string>({
  value,
  onChange,
  options,
  ariaLabel = 'Filter by status',
  prefixLabel = 'Status',
  className = '',
}: StatusDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected =
    options.find((opt) => opt.value === value) || options[0];

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!selected) return null;

  const SelectedIcon = selected.icon;

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex w-full items-center justify-between gap-2.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 focus:border-emerald-800 focus:outline-none whitespace-nowrap shrink-0"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <SelectedIcon className="h-3.5 w-3.5 text-[#0d1b2a] shrink-0" />
          {prefixLabel ? (
            <span className="text-slate-500 font-normal">{prefixLabel}:</span>
          ) : null}
          <span className="truncate font-semibold text-slate-900">
            {selected.label}
          </span>
          {typeof selected.count === 'number' && (
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              ({selected.count})
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#0d1b2a] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute right-0 z-30 mt-1.5 min-w-[230px] rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl"
        >
          {options.map((opt) => {
            const Icon = opt.icon;
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-xs transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'bg-slate-100 font-semibold text-slate-900'
                    : 'font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon className="h-3.5 w-3.5 text-[#0d1b2a] shrink-0" />
                  <span className="truncate">{opt.label}</span>
                </span>
                <span className="inline-flex items-center gap-2 shrink-0">
                  {typeof opt.count === 'number' && (
                    <span className="font-mono text-[11px] tabular-nums text-slate-500">
                      {opt.count}
                    </span>
                  )}
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 text-[#0d1b2a] shrink-0" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
