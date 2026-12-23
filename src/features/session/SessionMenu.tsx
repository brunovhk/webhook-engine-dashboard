import { ChevronDown, LogOut, UserRound } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { SessionStatus } from '../../core/http/session-manager';
import { useApi, useSession } from '../../core/query/api-context';
import { Button } from '../../shared/ui/Button';
import { describeSession } from './describe';

const LABELS: Record<SessionStatus, string> = {
  unknown: 'Demo session',
  active: 'Demo session',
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
        className="flex items-center gap-2 rounded-full border border-ink-700 bg-ink-800 py-1 pr-2.5 pl-1 text-sm font-medium whitespace-nowrap text-white hover:border-signal"
      >
        <span className="flex size-6 items-center justify-center rounded-full bg-signal text-ink-950">
          <UserRound aria-hidden="true" className="size-4" />
        </span>
        <span className="max-sm:sr-only">{LABELS[state.status]}</span>
        <ChevronDown aria-hidden="true" className="size-4 text-ink-300" />
      </button>
      {isOpen && (
        <div
          id={panelId}
          // Light, so its focus ring is the one for light surfaces.
          className="absolute right-0 z-40 mt-2 w-64 space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xl [&_:focus-visible]:outline-brand-600"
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
