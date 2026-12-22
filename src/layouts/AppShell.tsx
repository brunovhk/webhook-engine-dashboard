import { Menu } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Outlet } from 'react-router-dom';
import { HealthIndicator } from './HealthIndicator';
import { MobileDrawer } from './MobileDrawer';
import { SidebarNav } from './SidebarNav';

const DRAWER_ID = 'mobile-navigation';

interface AppShellProps {
  liveDemoBadge?: ReactNode;
}

export function AppShell({ liveDemoBadge }: AppShellProps) {
  const [isDrawerOpen, setDrawerOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  // Restore focus after the page is no longer inert.
  useEffect(() => {
    if (wasOpenRef.current && !isDrawerOpen) menuButtonRef.current?.focus();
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
              setDrawerOpen(true);
            }}
            className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu aria-hidden="true" className="size-5" />
            <span className="sr-only">Open navigation</span>
          </button>
          <div className="ml-auto flex items-center gap-4">
            <div data-slot="live-demo-badge">{liveDemoBadge}</div>
            <HealthIndicator />
          </div>
        </header>

        <main className="p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      {isDrawerOpen && <MobileDrawer id={DRAWER_ID} onClose={closeDrawer} />}
    </>
  );
}
