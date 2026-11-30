import styles from './ProtectedRoute.module.css';
import { Navigate, Outlet } from 'react-router-dom';
import { Alert } from '../../../../components/ui/Alert/Alert';
import { Button } from '../../../../components/ui/Button/Button';
import { Spinner } from '../../../../components/ui/Spinner/Spinner';
import { useAuth } from '../../state/useAuth';

export function ProtectedRoute() {
  const { status, bootstrapError, retryBootstrap, logout } = useAuth();

  if (status === 'checking') {
    return (
      <div className={styles.page}>
        <div className={styles.loading}>
          <Spinner size="md" label="Checking session" />
          <span>Checking your session...</span>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className={styles.page}>
        <div className={styles.errorCard}>
          <Alert variant="error" title="Authentication service unreachable">
            {bootstrapError ?? 'Could not verify your session. Please try again.'}
          </Alert>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={logout}>
              Sign out
            </Button>
            <Button onClick={() => void retryBootstrap()}>Retry</Button>
          </div>
        </div>
      </div>
    );
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
