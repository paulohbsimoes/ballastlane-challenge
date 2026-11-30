import { Outlet } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { useAuth } from '../features/auth/state/useAuth';

export function AppLayout() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white"
            >
              BW
            </span>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                Ballastlane Watchlist
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <span className="hidden text-sm text-slate-600 sm:inline">{user.email}</span>
            ) : null}
            <Button size="sm" variant="secondary" onClick={logout}>
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
