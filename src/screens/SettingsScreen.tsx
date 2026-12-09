import { Link, useNavigate } from 'react-router-dom';
import { Brain, ChevronRight, CreditCard, LogOut, Palette, Shield, Sparkles, Terminal, type LucideIcon } from 'lucide-react';
import { Screen, ScreenHeader, useGoBack } from '../shell/ui';
import { ThemeToggle } from '../theme/ThemeToggle';
import { useAuth } from '../auth/hooks/useAuth';
import { useAdminAuth } from '../admin/hooks/useAdminAuth';
import { updateSettings, useSettings } from '../settings/settings';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-xs font-medium uppercase tracking-wide text-muted">{title}</h2>
      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">{children}</div>
    </section>
  );
}

function LinkRow({ to, Icon, label, hint }: { to: string; Icon: LucideIcon; label: string; hint?: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-surface-2">
      <Icon className="h-5 w-5 text-accent-ink" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <ChevronRight className="h-4 w-4 text-muted" />
    </Link>
  );
}

export function SettingsScreen() {
  const back = useGoBack('/agent');
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { isAdmin } = useAdminAuth();
  const settings = useSettings();

  const out = async () => {
    try {
      await signOut();
    } catch (e) {
      console.error(e);
    }
    navigate('/agent');
  };

  return (
    <Screen>
      <ScreenHeader title="Settings" onBack={back} />
      <div className="space-y-5 px-4">
        <Section title="Account">
          <div className="px-4 py-3.5">
            <p className="font-medium">{user?.email ?? 'Guest'}</p>
            {!user && <p className="text-sm text-muted">Sign in to save chats and memory.</p>}
          </div>
          {user ? (
            <>
              <LinkRow to="/pricing" Icon={Sparkles} label="Plans and upgrade" />
              <LinkRow to="/billing" Icon={CreditCard} label="Billing" />
              <button type="button" onClick={() => void out()} className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-surface-2">
                <LogOut className="h-5 w-5 text-muted" /> <span className="font-medium">Sign out</span>
              </button>
            </>
          ) : (
            <LinkRow to="/login" Icon={LogOut} label="Log in or create account" />
          )}
        </Section>

        <Section title="Appearance">
          <div className="flex items-center gap-3 px-4 py-3.5">
            <Palette className="h-5 w-5 text-accent-ink" />
            <span className="flex-1 font-medium">Theme</span>
            <ThemeToggle />
          </div>
        </Section>

        <Section title="Chat">
          <div className="px-4 py-3.5">
            <p className="mb-2 font-medium">Model</p>
            <div className="flex rounded-full border border-line bg-surface-2 p-1">
              {(['smart', 'fast'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={settings.model === m} onClick={() => updateSettings({ model: m })} className={`flex-1 rounded-full py-2 text-sm font-semibold capitalize transition ${settings.model === m ? 'bg-accent text-on-accent' : 'text-muted hover:text-fg'}`}>
                  {m}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted">Smart uses the best model your plan allows. Fast is lighter and quicker.</p>
          </div>
          <LinkRow to="/memory" Icon={Brain} label="Memory" hint={settings.memory ? 'On' : 'Off'} />
          <LinkRow to="/connect" Icon={Sparkles} label="Connectors" hint="Tools Green can use" />
        </Section>

        <Section title="Privacy">
          <LinkRow to="/settings/privacy" Icon={Shield} label="Privacy and data" hint="Export or delete your data" />
        </Section>

        {isAdmin && (
          <Section title="Admin">
            <LinkRow to="/ops/dashboard" Icon={Terminal} label="Admin console" />
          </Section>
        )}

        <p className="pb-2 text-center text-xs text-muted">Green AI</p>
      </div>
    </Screen>
  );
}
