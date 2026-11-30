import styles from './LoginPage.module.css';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert } from '../../../../components/ui/Alert/Alert';
import { Button } from '../../../../components/ui/Button/Button';
import { Input } from '../../../../components/ui/Input/Input';
import { ApiError } from '../../../../lib/http/apiError';
import { validateLoginForm, type AuthFormErrors } from '../../model/validation';
import { useAuth } from '../../state/useAuth';

interface LoginLocationState {
  email?: string;
}

export function LoginPage() {
  const { login, notice, clearNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const prefilledEmail = (location.state as LoginLocationState | null)?.email ?? '';

  const [email, setEmail] = useState(prefilledEmail);
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<AuthFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    clearNotice();

    const validationErrors = validateLoginForm({ email, password });
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ email, password });
      navigate('/watchlist', { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
      } else {
        setFormError('Unable to sign in right now. Please try again.');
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
            Sign in to your account
          </h1>
          <p className={styles.description}>
            Manage your personal movie watchlist and search the movie catalog.
          </p>
        </header>

        <div className={styles.card}>
          <div className={styles.fields}>
            {notice ? <Alert variant={notice.variant}>{notice.message}</Alert> : null}
            {formError ? <Alert variant="error">{formError}</Alert> : null}

            <form aria-label="Sign in" onSubmit={(event) => void handleSubmit(event)} noValidate className={styles.fields}>
              <Input
                label="Email"
                type="email"
                name="email"
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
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
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                error={fieldErrors.password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
              />

              <Button type="submit" isLoading={isSubmitting} className={styles.submitButton}>
                {isSubmitting ? 'Signing in...' : 'Sign in'}
              </Button>
            </form>
          </div>

          <p className={styles.footer}>
            New here?{' '}
            <Link to="/register" className={styles.link}>
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
