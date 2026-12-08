import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { GoogleButton, OrDivider } from '../components/AuthControls';
import { useAuth } from '../hooks/useAuth';
import { signUpSchema, type SignUpInput } from '../utils/validation';
import { getAuthErrorMessage } from '../utils/errors';

export function RegisterPage() {
  const { signUp, signInWithGoogle } = useAuth();
  const [form, setForm] = useState<SignUpInput>({ email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof SignUpInput, string>>>({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleGoogle = async () => {
    setServerError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setServerError(getAuthErrorMessage(err));
    }
  };

  const handleChange = (field: keyof SignUpInput, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (serverError) setServerError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const result = signUpSchema.safeParse(form);
    if (!result.success) {
      const fieldErrors: Partial<Record<keyof SignUpInput, string>> = {};
      result.error.issues.forEach((err) => {
        const field = err.path[0] as keyof SignUpInput;
        if (!fieldErrors[field]) fieldErrors[field] = err.message;
      });
      setErrors(fieldErrors);
      return;
    }

    setSubmitting(true);
    setServerError('');

    try {
      await signUp(form.email, form.password);
      setSuccess(true);
    } catch (err) {
      setServerError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <AuthLayout title="Check your email" subtitle="Almost there!">
        <div className="text-center space-y-4">
          <div className="p-4 rounded-xl bg-accent/10 border border-accent/30">
            <p className="text-accent-ink text-sm">
              We've sent a verification email to <strong className="text-accent-ink font-semibold">{form.email}</strong>.
            </p>
          </div>
          <p className="text-muted text-sm">
            Please check your inbox and click the verification link to activate your account.
          </p>
          <Link
            to="/login"
            className="inline-block h-12 leading-[3rem] px-6 rounded-xl bg-accent hover:bg-accent-hover text-on-accent font-semibold transition"
          >
            Go to sign in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create your account" subtitle="Join Green AI and start exploring">
      <GoogleButton label="Sign up with Google" onClick={handleGoogle} />
      <OrDivider />
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-fg mb-1.5">
            Email
          </label>
          <input
            id="email"
            type="email"
            value={form.email}
            onChange={(e) => handleChange('email', e.target.value)}
            className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-fg placeholder:text-muted outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30"
            placeholder="you@example.com"
            autoComplete="email"
          />
          {errors.email && <p className="mt-1 text-sm text-danger">{errors.email}</p>}
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-medium text-fg mb-1.5">
            Password
          </label>
          <input
            id="password"
            type="password"
            value={form.password}
            onChange={(e) => handleChange('password', e.target.value)}
            className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-fg placeholder:text-muted outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30"
            placeholder="At least 8 characters"
            autoComplete="new-password"
          />
          {errors.password && <p className="mt-1 text-sm text-danger">{errors.password}</p>}
        </div>

        <div>
          <label htmlFor="confirmPassword" className="block text-sm font-medium text-fg mb-1.5">
            Confirm password
          </label>
          <input
            id="confirmPassword"
            type="password"
            value={form.confirmPassword}
            onChange={(e) => handleChange('confirmPassword', e.target.value)}
            className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-fg placeholder:text-muted outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30"
            placeholder="Repeat your password"
            autoComplete="new-password"
          />
          {errors.confirmPassword && <p className="mt-1 text-sm text-danger">{errors.confirmPassword}</p>}
        </div>

        <div className="p-3 rounded-xl bg-surface-2 border border-line">
          <p className="text-xs text-muted mb-1">Password must contain:</p>
          <ul className="text-xs text-muted space-y-0.5">
            <li className={form.password.length >= 8 ? 'text-accent-ink' : ''}>✓ At least 8 characters</li>
            <li className={/[A-Z]/.test(form.password) ? 'text-accent-ink' : ''}>✓ One uppercase letter</li>
            <li className={/[a-z]/.test(form.password) ? 'text-accent-ink' : ''}>✓ One lowercase letter</li>
            <li className={/[0-9]/.test(form.password) ? 'text-accent-ink' : ''}>✓ One number</li>
            <li className={/[^A-Za-z0-9]/.test(form.password) ? 'text-accent-ink' : ''}>✓ One special character</li>
          </ul>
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
              Creating account...
            </>
          ) : (
            'Create account'
          )}
        </button>

        <p className="text-center text-sm text-muted">
          Already have an account?{' '}
          <Link to="/login" className="text-accent-ink hover:underline transition">
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
