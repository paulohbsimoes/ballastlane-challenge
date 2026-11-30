import styles from './RegisterPage.module.css';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../../../../components/ui/Alert/Alert';
import { Button } from '../../../../components/ui/Button/Button';
import { Input } from '../../../../components/ui/Input/Input';
import { ApiError } from '../../../../lib/http/apiError';
import { normalizeEmail, validateRegisterForm, type AuthFormErrors } from '../../model/validation';
import { useAuth } from '../../state/useAuth';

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
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.heading}>
          <p className={styles.eyebrow}>
            Ballastlane Watchlist
          </p>
          <h1 className={styles.title}>
            Create your account
          </h1>
          <p className={styles.description}>
            Start tracking movies you plan to watch and ones you&apos;ve finished.
          </p>
        </header>

        <div className={styles.card}>
          <div className={styles.fields}>
            {formError ? (
              <Alert
                variant="error"
                action={
                  isDuplicate ? (
                    <Link
                      to="/login"
                      state={{ email: normalizeEmail(email) }}
                      className={styles.errorLink}
                    >
                      Sign in instead
                    </Link>
                  ) : undefined
                }
              >
                {formError}
              </Alert>
            ) : null}

            <form aria-label="Create account" onSubmit={(event) => void handleSubmit(event)} noValidate className={styles.fields}>
              <Input
                label="Email"
                type="email"
                name="email"
                required
                autoCapitalize="none"
                spellCheck={false}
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
                name="password"
                required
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
                name="confirmPassword"
                required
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

              <Button type="submit" isLoading={isSubmitting} className={styles.submitButton}>
                {isSubmitting ? 'Creating account...' : 'Create account'}
              </Button>
            </form>
          </div>

          <p className={styles.footer}>
            Already have an account?{' '}
            <Link to="/login" className={styles.link}>
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
