import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, LogOut, Settings, Sparkles, User } from 'lucide-react';
import { useAuth } from '../auth/hooks/useAuth';
import { ThemeToggle } from '../theme/ThemeToggle';

export function AccountMenu() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (err) {
      console.error('Sign out failed:', err);
    }
    setOpen(false);
  };

  const itemCls =
    'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-fg transition hover:bg-surface-2';

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Account and settings"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="grid h-12 w-12 place-items-center rounded-full border border-line bg-surface text-sm font-semibold text-fg transition hover:bg-surface-2"
      >
        {user?.email ? user.email.charAt(0).toUpperCase() : <User className="h-5 w-5" />}
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-72 rounded-2xl border border-line bg-surface p-2 shadow-2xl">
          <div className="px-3 pb-2 pt-1">
            <p className="truncate text-sm font-medium">{user?.email ?? 'Guest'}</p>
            {!user && <p className="text-xs text-muted">Sign in to sync across devices</p>}
          </div>

          <div className="px-3 pb-3">
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Theme</p>
            <ThemeToggle />
          </div>

          <div className="border-t border-line pt-1">
            <Link to="/settings" onClick={() => setOpen(false)} className={itemCls}>
              <Settings className="h-4 w-4 text-muted" /> Settings
            </Link>
            {user ? (
              <>
                <Link to="/pricing" onClick={() => setOpen(false)} className={itemCls}>
                  <Sparkles className="h-4 w-4 text-accent-ink" /> Plans and upgrade
                </Link>
                <Link to="/billing" onClick={() => setOpen(false)} className={itemCls}>
                  <CreditCard className="h-4 w-4 text-muted" /> Billing
                </Link>
                <button type="button" onClick={handleSignOut} className={itemCls}>
                  <LogOut className="h-4 w-4 text-muted" /> Sign out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setOpen(false)} className={itemCls}>
                  Log in
                </Link>
                <Link to="/register" onClick={() => setOpen(false)} className={itemCls}>
                  Create account
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
