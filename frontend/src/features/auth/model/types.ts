export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthTokenResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

export interface CredentialsRequest {
  email: string;
  password: string;
}

export interface AuthNotice {
  variant: 'info' | 'success' | 'warning';
  message: string;
}

export type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated' | 'error';
