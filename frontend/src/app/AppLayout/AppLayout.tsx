import styles from './AppLayout.module.css';
import { Outlet } from 'react-router-dom';
import { Button } from '../../components/ui/Button/Button';
import { useAuth } from '../../features/auth/state/useAuth';

export function AppLayout() {
  const { user, logout } = useAuth();

  return (
    <div className={styles.layout}>
      <header className={styles.header}>
        <div className={styles.headerContent}>
          <div className={styles.brand}>
            <span
              aria-hidden="true"
              className={styles.logo}
            >
              BW
            </span>
            <div>
              <h1 className={styles.title}>
                Ballastlane Watchlist
              </h1>
            </div>
          </div>

          <div className={styles.account}>
            {user ? (
              <span className={styles.email}>{user.email}</span>
            ) : null}
            <Button size="sm" variant="secondary" onClick={logout}>
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
