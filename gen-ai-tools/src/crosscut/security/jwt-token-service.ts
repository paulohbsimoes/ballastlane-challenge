import jwt, { type SignOptions } from 'jsonwebtoken';
import type { TokenPayload, TokenService } from '../ports/security.port.js';

interface RawJwtClaims {
  sub?: unknown;
  email?: unknown;
}

export class JwtTokenService implements TokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string = '24h',
  ) {}

  sign(payload: TokenPayload): string {
    const options: SignOptions = {
      algorithm: 'HS256',
      expiresIn: this.expiresIn as SignOptions['expiresIn'],
      subject: payload.userId,
    };
    return jwt.sign({ email: payload.email }, this.secret, options);
  }

  verify(token: string): TokenPayload | null {
    try {
      const decoded = jwt.verify(token, this.secret, {
        algorithms: ['HS256'],
      }) as RawJwtClaims;
      if (typeof decoded.sub !== 'string' || typeof decoded.email !== 'string') {
        return null;
      }
      return { userId: decoded.sub, email: decoded.email };
    } catch {
      return null;
    }
  }
}
