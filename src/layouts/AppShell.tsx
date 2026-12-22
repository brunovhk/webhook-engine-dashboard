import { Menu } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Outlet, useLocation } from 'react-router-dom';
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
      <div className="min-h-screen lg:pl-60" inert={isDrawerOpen}>
        <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-6 border-r border-slate-200 bg-white p-4 lg:flex">
          <p className="px-3 text-base font-semibold">Webhook Engine</p>
          <SidebarNav />
        </aside>

        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4">
          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={isDrawerOpen}
            aria-controls={isDrawerOpen ? DRAWER_ID : undefined}
            onClick={() => {
              setOpenedAt(locationKey);
            }}
            className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu aria-hidden="true" className="size-5" />
            <span className="sr-only">Open navigation</span>
          </button>
          <div className="ml-auto flex items-center gap-4">
            {sessionMenu}
            {healthIndicator}
          </div>
        </header>

        {banners}

        <main ref={mainRef} tabIndex={-1} className="p-4 outline-none sm:p-6">
          <Outlet />
        </main>
      </div>

      {isDrawerOpen && <MobileDrawer id={DRAWER_ID} onClose={closeDrawer} />}
    </>
  );
}
