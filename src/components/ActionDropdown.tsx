import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, MoreVertical, type LucideIcon } from 'lucide-react';

export interface ActionDropdownItem {
  id: string;
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'default' | 'primary' | 'danger';
  dividerBefore?: boolean;
}

interface ActionDropdownProps {
  items: ActionDropdownItem[];
  label?: string;
  ariaLabel?: string;
  openUpwards?: boolean;
  variant?: 'solid' | 'outline';
  menuWidthClass?: string;
}

interface MenuCoords {
  right: number;
  top?: number;
  bottom?: number;
}

export function ActionDropdown({
  items,
  label = 'Actions',
  ariaLabel = 'Row actions',
  openUpwards = false,
  variant = 'outline',
  menuWidthClass = 'w-56',
}: ActionDropdownProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuHeight = menuRef.current?.offsetHeight ?? Math.min(items.length * 36 + 16, 320);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const shouldFlipUp =
      openUpwards ? spaceAbove >= 120 : spaceBelow < menuHeight + 12 && spaceAbove > spaceBelow;

    const right = Math.max(8, window.innerWidth - rect.right);
    if (shouldFlipUp) {
      setCoords({
        right,
        bottom: Math.max(8, window.innerHeight - rect.top + 6),
      });
    } else {
      setCoords({
        right,
        top: Math.min(window.innerHeight - 16, rect.bottom + 6),
      });
    }
  }, [items.length, openUpwards]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition]);

  if (items.length === 0) return null;

  const menuNode =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={ariaLabel}
            onClick={(e) => e.stopPropagation()}
            style={
              coords
                ? {
                    position: 'fixed',
                    right: `${coords.right}px`,
                    ...(coords.top !== undefined ? { top: `${coords.top}px` } : {}),
                    ...(coords.bottom !== undefined ? { bottom: `${coords.bottom}px` } : {}),
                    zIndex: 70,
                  }
                : {
                    position: 'fixed',
                    visibility: 'hidden',
                    top: 0,
                    right: 0,
                    zIndex: 70,
                  }
            }
            className={`${menuWidthClass} max-h-[75vh] overflow-y-auto rounded-lg border border-slate-200 bg-white py-1.5 text-left shadow-xl`}
          >
            {items.map((item) => {
              const Icon = item.icon;
              const toneClass =
                item.tone === 'danger'
                  ? 'text-rose-700 hover:bg-rose-50'
                  : item.tone === 'primary'
                  ? 'font-semibold text-emerald-900 hover:bg-emerald-50'
                  : 'text-slate-800 hover:bg-slate-50';
              const iconToneClass =
                item.tone === 'danger' ? 'text-rose-700' : 'text-[#0d1b2a]';

              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false);
                    item.onClick();
                  }}
                  className={`flex w-full items-center gap-2 px-3.5 py-2 text-xs font-medium transition-colors disabled:opacity-50 whitespace-nowrap ${
                    item.dividerBefore ? 'mt-1 border-t border-slate-100 pt-2' : ''
                  } ${toneClass}`}
                >
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${iconToneClass}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          variant === 'solid'
            ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)] hover:brightness-90'
            : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
        }`}
      >
        <MoreVertical
          className={`h-3.5 w-3.5 ${
            variant === 'solid' ? '' : 'text-[#0d1b2a]'
          }`}
        />
        <span>{label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform duration-150 ${
            variant === 'solid' ? '' : 'text-[#0d1b2a]'
          } ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {menuNode}
    </div>
  );
}
