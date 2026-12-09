import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Menu, Shield } from 'lucide-react';
import { useAdminAuth } from '../hooks/useAdminAuth';

interface AdminHeaderProps {
  onMenuClick: () => void;
}

const routeTitles: Record<string, string> = {
  '/ops/dashboard': 'Command overview',
  '/ops/users': 'Personnel',
  '/ops/payments': 'Payments',
  '/ops/revenue': 'Revenue',
  '/ops/subscriptions': 'Subscriptions',
  '/ops/usage': 'AI usage',
  '/ops/conversations': 'Comms log',
  '/ops/prompts': 'Prompts',
  '/ops/files': 'Files',
  '/ops/features': 'Feature flags',
  '/ops/audit': 'Audit logs',
  '/ops/health': 'System health',
};

function UtcClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return <span className="tabular-nums">{now.toISOString().slice(0, 19).replace('T', ' ')}Z</span>;
}

export function AdminHeader({ onMenuClick }: AdminHeaderProps) {
  const location = useLocation();
  const { profile, isSuperAdmin } = useAdminAuth();

  const basePath = '/' + location.pathname.split('/').slice(1, 3).join('/');
  const title = routeTitles[basePath] ?? 'Console';

  return (
    <header className="h-14 border-b border-gray-800 bg-gray-900/80 backdrop-blur-md flex items-center justify-between px-4 lg:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button onClick={onMenuClick} aria-label="Menu" className="p-1.5 text-gray-400 hover:text-white transition-colors lg:hidden">
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <p className="hidden text-[10px] uppercase tracking-[0.3em] text-gray-500 sm:block">Sector // {location.pathname.split('/')[2] ?? 'main'}</p>
          <h1 className="truncate text-lg font-bold text-white hud-glow">{title}</h1>
        </div>
      </div>

      <div className="flex items-center gap-3 text-[11px] text-gray-400">
        <span className="hidden items-center gap-2 md:flex">
          <span className="w-2 h-2 rounded-full bg-emerald-500 hud-blink" />
          <span className="uppercase tracking-[0.2em] text-emerald-400">Systems online</span>
        </span>
        <span className="hidden lg:inline"><UtcClock /></span>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-800 border border-gray-700">
          <Shield className={`w-4 h-4 ${isSuperAdmin ? 'text-amber-400' : 'text-emerald-400'}`} />
          <span className="max-w-[10rem] truncate uppercase tracking-wider text-gray-300">
            {profile?.display_name ?? profile?.email ?? 'Operator'}
          </span>
        </div>
      </div>
    </header>
  );
}
