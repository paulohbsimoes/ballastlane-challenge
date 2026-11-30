import { NotFoundPage } from './NotFoundPage/NotFoundPage';
import { Navigate, Route, Routes } from 'react-router-dom';
import { GuestOnlyRoute } from '../features/auth/components/GuestOnlyRoute/GuestOnlyRoute';
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute/ProtectedRoute';
import { LoginPage } from '../features/auth/pages/LoginPage/LoginPage';
import { RegisterPage } from '../features/auth/pages/RegisterPage/RegisterPage';
import { useAuth } from '../features/auth/state/useAuth';
import { WatchlistPage } from '../features/watchlist/pages/WatchlistPage/WatchlistPage';
import { AppLayout } from './AppLayout/AppLayout';

function HomeRedirect() {
  const { status } = useAuth();
  if (status === 'authenticated') {
    return <Navigate to="/watchlist" replace />;
  }
  return <Navigate to="/login" replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />

      <Route element={<GuestOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/watchlist" element={<WatchlistPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
