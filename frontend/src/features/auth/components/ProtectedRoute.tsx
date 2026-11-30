import { Navigate, Outlet } from 'react-router-dom';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import { useAuth } from '../state/useAuth';

export function ProtectedRoute() {
  const { status, bootstrapError, retryBootstrap, logout } = useAuth();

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

  if (status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <Alert variant="error" title="Authentication service unreachable">
            {bootstrapError ?? 'Could not verify your session. Please try again.'}
          </Alert>
          <div className="flex justify-end gap-2">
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
