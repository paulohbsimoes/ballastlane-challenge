import { Navigate, Outlet } from 'react-router-dom';
import { Spinner } from '../../../components/ui/Spinner';
import { useAuth } from '../state/useAuth';

export function GuestOnlyRoute() {
  const { status } = useAuth();

  if (status === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 text-sm font-medium text-slate-700 shadow-xs">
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
