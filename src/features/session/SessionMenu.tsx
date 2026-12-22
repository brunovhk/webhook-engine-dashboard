import { ChevronDown, LogOut } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { SessionStatus } from '../../core/http/session-manager';
import { useApi, useSession } from '../../core/query/api-context';
import { Button } from '../../shared/ui/Button';
import { describeSession } from './describe';

const LABELS: Record<SessionStatus, string> = {
  unknown: 'Live demo',
  active: 'Live demo',
  'signing-out': 'Signing out',
  'signed-out': 'Signed out',
  unavailable: 'Demo disabled',
  'rate-limited': 'Demo paused',
  error: 'Session error',
};

/** The header badge, which opens the state of the session and the way out. */
export function SessionMenu() {
  const { session } = useApi();
  const state = useSession();
  const { key: locationKey } = useLocation();
  // The history entry the menu was opened on, or null while it is closed.
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  if (openedAt !== null && openedAt !== locationKey) setOpenedAt(null);
  const isOpen = openedAt !== null;
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpenedAt(null);
      buttonRef.current?.focus();
    };
    // A click or a Tab that leaves the menu closes it.
    const handleOutside = (event: Event) => {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target)
      ) {
        setOpenedAt(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('focusin', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('focusin', handleOutside);
    };
  }, [isOpen]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={() => {
          setOpenedAt(isOpen ? null : locationKey);
        }}
        className="flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-indigo-700 hover:bg-indigo-100"
      >
        {LABELS[state.status]}
        <ChevronDown aria-hidden="true" className="size-3" />
      </button>
      {isOpen && (
        <div
          id={panelId}
          className="absolute right-0 z-40 mt-2 w-60 space-y-3 rounded-lg border border-slate-200 bg-white p-3 shadow-lg"
        >
          <p className="text-sm text-slate-700">{describeSession(state)}</p>
          <Button
            className="flex w-full items-center justify-center gap-2"
            aria-disabled={state.status === 'signing-out'}
            onClick={() => {
              setOpenedAt(null);
              buttonRef.current?.focus();
              void session.signOut();
            }}
          >
            <LogOut aria-hidden="true" className="size-4" />
            Sign out
          </Button>
        </div>
      )}
    </div>
  );
}
