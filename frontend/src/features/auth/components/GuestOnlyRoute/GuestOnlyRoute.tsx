import styles from './GuestOnlyRoute.module.css';
import { Navigate, Outlet } from 'react-router-dom';
import { Spinner } from '../../../../components/ui/Spinner/Spinner';
import { useAuth } from '../../state/useAuth';

export function GuestOnlyRoute() {
  const { status } = useAuth();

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

  if (status === 'authenticated') {
    return <Navigate to="/watchlist" replace />;
  }

  return <Outlet />;
}
