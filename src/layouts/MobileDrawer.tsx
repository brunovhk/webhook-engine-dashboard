import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { SidebarNav } from './SidebarNav';

/** Matches Tailwind's `lg` breakpoint, where the fixed sidebar takes over. */
const DESKTOP_QUERY = '(min-width: 64rem)';

interface MobileDrawerProps {
  id: string;
  onClose: () => void;
}

export function MobileDrawer({ id, onClose }: MobileDrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    // Without this, widening the window would hide the drawer while the page
    // behind it stays inert.
    const desktop = window.matchMedia(DESKTOP_QUERY);
    const handleBreakpoint = (event: MediaQueryListEvent) => {
      if (event.matches) onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    desktop.addEventListener('change', handleBreakpoint);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      desktop.removeEventListener('change', handleBreakpoint);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-slate-900/40"
        onClick={onClose}
      />
      <div
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation menu"
        className="relative flex h-full w-64 flex-col gap-4 bg-white p-4 shadow-xl"
      >
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          className="self-end rounded-md p-2 text-slate-600 hover:bg-slate-100"
        >
          <X aria-hidden="true" className="size-5" />
          <span className="sr-only">Close navigation</span>
        </button>
        <SidebarNav onNavigate={onClose} />
      </div>
    </div>
  );
}
