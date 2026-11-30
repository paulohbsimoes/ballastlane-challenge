import { createContext } from 'react';
import type { AuthNotice, AuthStatus, AuthUser, CredentialsRequest } from '../model/types';

export interface RegisterOutcome {
  autoSignedIn: boolean;
}

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  notice: AuthNotice | null;
  bootstrapError: string | null;
  login: (credentials: CredentialsRequest) => Promise<void>;
  register: (credentials: CredentialsRequest) => Promise<RegisterOutcome>;
  logout: () => void;
  handleUnauthorized: () => void;
  retryBootstrap: () => Promise<void>;
  clearNotice: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
