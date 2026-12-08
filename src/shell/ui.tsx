import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function useGoBack(fallback = '/agent') {
  const navigate = useNavigate();
  return () => {
    if (window.history.length > 1) navigate(-1);
    else navigate(fallback);
  };
}

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  action,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  action?: ReactNode;
}) {
  return (
    <header className="flex items-center gap-4 px-4 pt-4 pb-3">
      {onBack && (
        <button
          type="button"
          aria-label="Back"
          onClick={onBack}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line bg-surface text-fg transition hover:bg-surface-2"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[26px] font-bold leading-8 tracking-tight">{title}</h1>
        {subtitle && <p className="truncate text-[15px] text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

/** Scrollable page body, centred on wide screens. */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-xl pb-8">{children}</div>
    </div>
  );
}

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-2xl border border-line bg-surface ${className}`}>{children}</div>;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement>;

export function PrimaryButton({ className = '', ...props }: BtnProps) {
  return (
    <button
      type="button"
      {...props}
      className={`flex h-14 w-full items-center justify-center gap-2 rounded-full bg-accent text-base font-semibold text-on-accent transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    />
  );
}

export function OutlineButton({ className = '', ...props }: BtnProps) {
  return (
    <button
      type="button"
      {...props}
      className={`flex h-12 items-center justify-center gap-2 rounded-full border border-accent/60 px-5 text-[15px] font-semibold text-accent-ink transition hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    />
  );
}
