import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { useAuth } from '../hooks/useAuth';
import { forgotPasswordSchema, type ForgotPasswordInput } from '../utils/validation';
import { getAuthErrorMessage } from '../utils/errors';

export function ForgotPasswordPage() {
  const { forgotPassword } = useAuth();
  const [form, setForm] = useState<ForgotPasswordInput>({ email: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof ForgotPasswordInput, string>>>({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleChange = (value: string) => {
    setForm({ email: value });
    if (errors.email) setErrors({});
    if (serverError) setServerError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const result = forgotPasswordSchema.safeParse(form);
    if (!result.success) {
      const fieldErrors: Partial<Record<keyof ForgotPasswordInput, string>> = {};
      result.error.issues.forEach((err) => {
        const field = err.path[0] as keyof ForgotPasswordInput;
        if (!fieldErrors[field]) fieldErrors[field] = err.message;
      });
      setErrors(fieldErrors);
      return;
    }

    setSubmitting(true);
    setServerError('');

    try {
      await forgotPassword(form.email);
      setSuccess(true);
    } catch (err) {
      setServerError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <AuthLayout title="Check your email" subtitle="Password reset link sent">
        <div className="text-center space-y-4">
          <div className="p-4 rounded-xl bg-accent/10 border border-accent/30">
            <p className="text-accent-ink text-sm">
              If an account exists with <strong className="text-accent-ink font-semibold">{form.email}</strong>, you'll receive a
              password reset link shortly.
            </p>
          </div>
          <Link
            to="/login"
            className="inline-block h-12 leading-[3rem] px-6 rounded-xl bg-accent hover:bg-accent-hover text-on-accent font-semibold transition"
          >
            Back to sign in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Reset your password" subtitle="Enter your email and we'll send you a reset link">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-fg mb-1.5">
            Email
          </label>
          <input
            id="email"
            type="email"
            value={form.email}
            onChange={(e) => handleChange(e.target.value)}
            className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-fg placeholder:text-muted outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30"
            placeholder="you@example.com"
            autoComplete="email"
          />
          {errors.email && <p className="mt-1 text-sm text-danger">{errors.email}</p>}
        </div>

        {serverError && (
          <div className="p-3 rounded-xl bg-danger/10 border border-danger/30">
            <p className="text-sm text-danger">{serverError}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-12 rounded-xl bg-accent hover:bg-accent-hover text-on-accent font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {submitting ? (
            <>
              <div className="w-4 h-4 border-2 border-on-accent border-t-transparent rounded-full animate-spin" />
              Sending...
            </>
          ) : (
            'Send reset link'
          )}
        </button>

        <p className="text-center text-sm text-muted">
          Remember your password?{' '}
          <Link to="/login" className="text-accent-ink hover:underline transition">
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
