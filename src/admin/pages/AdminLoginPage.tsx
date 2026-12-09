import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { checkAdminStatus } from '../services/adminAuth';
import { setAdminPasscode } from '../services/passcode';
import '../ops.css';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;

      setAdminPasscode(passcode.trim());
      await checkAdminStatus(data?.session?.access_token);
      navigate('/ops/dashboard', { replace: true });
    } catch (err) {
      setAdminPasscode('');
      await supabase.auth.signOut().catch(() => {});
      const message = err instanceof Error ? err.message : 'Login failed';
      setError(message === 'Not authorized'
        ? 'Wrong passcode, or this account has no admin access.'
        : message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ops min-h-screen flex items-center justify-center px-4">
      <div className="relative z-10 max-w-md w-full bg-gray-900 border border-gray-700 rounded-xl p-8 hud-sweep">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <div className="w-14 h-14 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
              <Shield className="w-7 h-7 text-emerald-400" />
            </div>
          </div>
          <p className="text-[10px] uppercase tracking-[0.35em] text-emerald-400 mb-2 hud-blink">Restricted access</p>
          <h1 className="text-3xl font-bold text-white mb-2 hud-glow">Green//Ops</h1>
          <p className="text-gray-500 text-xs uppercase tracking-[0.2em]">Authenticate to enter the console</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-400 mb-1">
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-gray-700 bg-gray-800 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition"
              placeholder="admin@example.com"
              autoComplete="email"
              required
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-400 mb-1">
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-gray-700 bg-gray-800 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition"
              placeholder="Enter your password"
              autoComplete="current-password"
              required
            />
          </div>

          <div>
            <label htmlFor="passcode" className="block text-sm font-medium text-gray-400 mb-1">
              Admin passcode
            </label>
            <input
              id="passcode"
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-gray-700 bg-gray-800 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition"
              placeholder="Passcode"
              autoComplete="off"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-900/30 border border-red-800/50">
              <p className="text-sm text-red-400">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Verifying
              </>
            ) : (
              'Authenticate'
            )}
          </button>

          <div className="text-center space-y-2">
            <p className="text-sm text-gray-500">
              Not an operator?{' '}
              <Link to="/login" className="text-emerald-500 hover:text-emerald-400 transition">
                User login
              </Link>
            </p>

          </div>
        </form>
      </div>
    </div>
  );
}
