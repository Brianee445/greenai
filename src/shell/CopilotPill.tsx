import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Leaf, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

const KEY = 'greenai-pill-y';
const SIZE = 56;
const EDGE = 12;

export function CopilotPill({ tabs }: { tabs: { to: string; label: string; Icon: LucideIcon }[] }) {
  const { pathname } = useLocation();
  const [y, setY] = useState(() => {
    try {
      const v = Number(window.localStorage.getItem(KEY));
      if (v > 0) return v;
    } catch {
      /* ignore */
    }
    return Math.round(window.innerHeight * 0.42);
  });
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ startY: number; startTop: number; moved: boolean } | null>(null);

  const clamp = (v: number) => Math.min(Math.max(v, 72), window.innerHeight - SIZE - 150);

  useEffect(() => {
    const onResize = () => setY((v) => clamp(v));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  useEffect(() => setOpen(false), [pathname]);

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startY: e.clientY, startTop: y, moved: false };
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.abs(dy) < 6) return;
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
      setOpen(false);
    }
    setY(clamp(d.startTop + dy));
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d) return;
    if (d.moved) {
      try {
        window.localStorage.setItem(KEY, String(Math.round(y)));
      } catch {
        /* ignore */
      }
    } else setOpen((v) => !v);
  };

  const upward = y > window.innerHeight / 2;

  return (
    <div className="lg:hidden">
      {open && <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />}
      <div className="fixed z-50" style={{ top: y, right: EDGE, transition: dragging ? 'none' : 'top 0.2s ease' }}>
        <button
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          style={{ width: SIZE, height: SIZE, touchAction: 'none' }}
          className={`grid place-items-center rounded-full border border-accent/50 bg-surface text-accent-ink shadow-xl shadow-black/30 backdrop-blur transition-transform ${dragging ? 'scale-110' : ''} ${open ? 'bg-accent text-on-accent' : ''}`}
        >
          {open ? <X className="h-6 w-6" /> : <Leaf className="h-6 w-6" />}
          {!open && <span className="pointer-events-none absolute inset-0 rounded-full bg-accent/20 animate-ping-slow" />}
        </button>
        {open && (
          <nav
            aria-label="Pages"
            className={`absolute right-[68px] w-48 origin-right rounded-2xl border border-line bg-surface p-1.5 shadow-2xl animate-popIn ${upward ? 'bottom-0' : 'top-0'}`}
          >
            {tabs.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition ${isActive ? 'bg-accent/10 text-accent-ink' : 'hover:bg-surface-2'}`
                }
              >
                <Icon className="h-5 w-5" /> {label}
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
