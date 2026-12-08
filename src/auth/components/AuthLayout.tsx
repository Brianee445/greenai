import { Leaf } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { ThemeToggle } from '../../theme/ThemeToggle';

interface AuthLayoutProps {
  children: ReactNode;
  title: string;
  subtitle: string;
}

export function AuthLayout({ children, title, subtitle }: AuthLayoutProps) {
  return (
    <div className="flex h-full flex-col overflow-y-auto bg-bg text-fg">
      <header className="flex items-center justify-between px-6 py-5">
        <Link to="/" className="flex items-center gap-2 text-lg font-semibold">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/15 text-accent-ink">
            <Leaf className="h-5 w-5" />
          </span>
          Green AI
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-8">
        <div className="w-full max-w-[400px]">
          <h1 className="text-center text-[32px] font-semibold leading-tight tracking-tight">{title}</h1>
          <p className="mt-2 text-center text-[15px] text-muted">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </main>

      <footer className="px-6 pb-6 text-center text-xs text-muted">
        By continuing, you agree to Green AI&apos;s terms and privacy policy.
      </footer>
    </div>
  );
}
