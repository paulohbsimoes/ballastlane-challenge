import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { ApiError } from '../../../lib/http/apiError';
import { normalizeEmail, validateRegisterForm, type AuthFormErrors } from '../model/validation';
import { useAuth } from '../state/useAuth';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<AuthFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isDuplicate, setIsDuplicate] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setIsDuplicate(false);

    const validationErrors = validateRegisterForm({ email, password, confirmPassword });
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const outcome = await register({ email, password });
      if (outcome.autoSignedIn) {
        navigate('/watchlist', { replace: true });
      } else {
        navigate('/login', {
          replace: true,
          state: { email: normalizeEmail(email) },
        });
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
        setIsDuplicate(error.status === 409);
      } else {
        setFormError('Unable to create your account right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
            Ballastlane Watchlist
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Create your account
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Start tracking movies you plan to watch and ones you&apos;ve finished.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="space-y-4">
            {formError ? (
              <Alert
                variant="error"
                action={
                  isDuplicate ? (
                    <Link
                      to="/login"
                      state={{ email: normalizeEmail(email) }}
                      className="text-xs font-semibold text-rose-800 underline hover:text-rose-950"
                    >
                      Sign in instead
                    </Link>
                  ) : undefined
                }
              >
                {formError}
              </Alert>
            ) : null}

            <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-4">
              <Input
                label="Email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                error={fieldErrors.email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }
                }}
              />

              <Input
                label="Password"
                type="password"
                autoComplete="new-password"
                placeholder="At least 12 characters"
                helperText="Use 12–128 characters. Spaces are preserved."
                value={password}
                error={fieldErrors.password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
              />

              <Input
                label="Confirm password"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                error={fieldErrors.confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  if (fieldErrors.confirmPassword) {
                    setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                  }
                }}
              />

              <Button type="submit" isLoading={isSubmitting} className="w-full">
                {isSubmitting ? 'Creating account...' : 'Create account'}
              </Button>
            </form>
          </div>

          <p className="mt-6 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-500">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
