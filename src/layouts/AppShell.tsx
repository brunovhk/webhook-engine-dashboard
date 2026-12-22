import { Menu } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Brand } from '../shared/ui/Brand';
import { DESKTOP_QUERY } from './breakpoints';
import { MobileDrawer } from './MobileDrawer';
import { SidebarNav } from './SidebarNav';

const DRAWER_ID = 'mobile-navigation';

interface AppShellProps {
  sessionMenu?: ReactNode;
  healthIndicator?: ReactNode;
  banners?: ReactNode;
}

export function AppShell({
  sessionMenu,
  healthIndicator,
  banners,
}: AppShellProps) {
  const location = useLocation();
  const { key: locationKey } = location;
  const locationState: unknown = location.state;
  const hasEntered =
    typeof locationState === 'object' &&
    locationState !== null &&
    'entered' in locationState;
  // The history entry the drawer was opened on, or null while it is closed.
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  // Back/forward navigation must not leave the drawer covering another page.
  if (openedAt !== null && openedAt !== locationKey) setOpenedAt(null);
  const isDrawerOpen = openedAt !== null;
  const mainRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const closeDrawer = useCallback(() => {
    setOpenedAt(null);
  }, []);

  // Coming from the entrance, the page is where the visitor is now.
  useEffect(() => {
    if (hasEntered) mainRef.current?.focus();
  }, [hasEntered]);

  // Restore focus after the page is no longer inert.
  useEffect(() => {
    if (wasOpenRef.current && !isDrawerOpen) {
      // The menu button is hidden on desktop and cannot take focus there.
      const isDesktop = window.matchMedia(DESKTOP_QUERY).matches;
      (isDesktop ? mainRef : menuButtonRef).current?.focus();
    }
    wasOpenRef.current = isDrawerOpen;
  }, [isDrawerOpen]);

  return (
    <>
      <div className="min-h-screen" inert={isDrawerOpen}>
        <header className="on-ink sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-ink-700 bg-ink-950 px-3 sm:px-5">
          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={isDrawerOpen}
            aria-controls={isDrawerOpen ? DRAWER_ID : undefined}
            onClick={() => {
              setOpenedAt(locationKey);
            }}
            className="rounded-md p-2 text-ink-300 hover:bg-ink-800 hover:text-white lg:hidden"
          >
            <Menu aria-hidden="true" className="size-5" />
            <span className="sr-only">Open navigation</span>
          </button>
          <Brand className="max-sm:[&>span:last-child]:sr-only" />
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {healthIndicator}
            {sessionMenu}
          </div>
        </header>

        <aside className="on-ink fixed top-16 bottom-0 left-0 hidden w-60 flex-col bg-ink-950 p-3 lg:flex">
          <SidebarNav />
        </aside>

        <div className="lg:pl-60">
          {banners}

          <main
            ref={mainRef}
            tabIndex={-1}
            className="mx-auto max-w-7xl p-4 outline-none sm:p-8"
          >
            <Outlet />
          </main>
        </div>
      </div>

      {isDrawerOpen && <MobileDrawer id={DRAWER_ID} onClose={closeDrawer} />}
    </>
  );
}
