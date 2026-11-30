export interface PasswordHasher {
  hash(plainText: string): Promise<string>;
  verify(plainText: string, storedHash: string): Promise<boolean>;
}

export interface TokenPayload {
  userId: string;
  email: string;
}

export interface TokenService {
  sign(payload: TokenPayload): string;
  verify(token: string): TokenPayload | null;
}
