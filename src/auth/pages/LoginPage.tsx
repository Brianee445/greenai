import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { AuthField, AuthSubmit, GoogleButton, OrDivider } from '../components/AuthControls';
import { useAuth } from '../hooks/useAuth';
import { signInSchema, type SignInInput } from '../utils/validation';
import { getAuthErrorMessage } from '../utils/errors';

export function LoginPage() {
  const navigate = useNavigate();
  const { signIn, signInWithGoogle } = useAuth();
  const [form, setForm] = useState<SignInInput>({ email: '', password: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof SignInInput, string>>>({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (field: keyof SignInInput, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (serverError) setServerError('');
  };

  const handleGoogle = async () => {
    setServerError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setServerError(getAuthErrorMessage(err));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const result = signInSchema.safeParse(form);
    if (!result.success) {
      const fieldErrors: Partial<Record<keyof SignInInput, string>> = {};
      result.error.issues.forEach((err) => {
        const field = err.path[0] as keyof SignInInput;
        if (!fieldErrors[field]) fieldErrors[field] = err.message;
      });
      setErrors(fieldErrors);
      return;
    }

    setSubmitting(true);
    setServerError('');

    try {
      await signIn(form.email, form.password);
      navigate('/', { replace: true });
    } catch (err) {
      setServerError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your Green AI account">
      <GoogleButton onClick={handleGoogle} />
      <OrDivider />
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <AuthField
          id="email"
          label="Email"
          type="email"
          value={form.email}
          onChange={(e) => handleChange('email', e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          error={errors.email}
        />
        <AuthField
          id="password"
          label="Password"
          type="password"
          value={form.password}
          onChange={(e) => handleChange('password', e.target.value)}
          placeholder="Enter your password"
          autoComplete="current-password"
          error={errors.password}
        />

        {serverError && (
          <div className="rounded-xl border border-danger/30 bg-danger/10 p-3">
            <p className="text-sm text-danger">{serverError}</p>
          </div>
        )}

        <AuthSubmit loading={submitting} loadingText="Signing in...">
          Continue with email
        </AuthSubmit>

        <div className="space-y-2 pt-1 text-center">
          <Link to="/forgot-password" className="block text-sm text-accent-ink transition hover:underline">
            Forgot your password?
          </Link>
          <p className="text-sm text-muted">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="text-accent-ink transition hover:underline">
              Sign up
            </Link>
          </p>
        </div>
      </form>
    </AuthLayout>
  );
}
