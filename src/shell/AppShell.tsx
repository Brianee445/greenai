import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { CopilotPill } from './CopilotPill';
import { Brain, Compass, History, Leaf, Plug, Sparkles, type LucideIcon } from 'lucide-react';

const TABS: { to: string; label: string; Icon: LucideIcon }[] = [
  { to: '/agent', label: 'Agent', Icon: Sparkles },
  { to: '/explore', label: 'Explore', Icon: Compass },
  { to: '/history', label: 'Chats', Icon: History },
  { to: '/connect', label: 'Connect', Icon: Plug },
  { to: '/memory', label: 'Memory', Icon: Brain },
];

export function AppShell() {
  const { pathname } = useLocation();
  const section = pathname.split('/')[1] || 'agent';
  // Inside a chat the tabs fold into the draggable pill.
  const inChat = /^\/agent\/(?!project$)[^/]+$/.test(pathname);
  return (
    <div className="flex h-full flex-col bg-bg text-fg lg:flex-row">
      {/* Desktop rail */}
      <nav
        aria-label="Primary"
        className="hidden w-[88px] shrink-0 flex-col items-center gap-1 border-r border-line py-4 lg:flex"
      >
        <NavLink to="/agent" aria-label="Green AI home" className="mb-4 grid h-11 w-11 place-items-center rounded-2xl bg-accent/15 text-accent-ink">
          <Leaf className="h-6 w-6" />
        </NavLink>
        {TABS.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex w-[72px] flex-col items-center gap-1 rounded-2xl py-2.5 text-[11px] font-medium transition ${
                isActive ? 'bg-accent/10 text-accent-ink' : 'text-muted hover:bg-surface-2 hover:text-fg'
              }`
            }
          >
            <Icon className="h-5 w-5" />
            {label}
          </NavLink>
        ))}
      </nav>

      <main key={section} className="min-h-0 min-w-0 flex-1 overflow-hidden animate-fadeIn">
        <Outlet />
      </main>

      {inChat && <CopilotPill tabs={TABS} />}

      {/* Mobile bottom nav */}
      <nav
        aria-label="Primary"
        className={`${inChat ? 'hidden' : 'grid'} shrink-0 grid-cols-5 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] lg:hidden`}
      >
        {TABS.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition ${
                isActive ? 'text-accent-ink' : 'text-muted'
              }`
            }
          >
            <Icon className="h-6 w-6" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
