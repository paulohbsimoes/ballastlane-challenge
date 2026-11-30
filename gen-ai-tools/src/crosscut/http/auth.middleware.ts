import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { UnauthorizedError } from '../../domain/errors.js';
import type { TokenPayload, TokenService } from '../ports/security.port.js';
import type { UserRepository } from '../ports/user-repository.port.js';

export interface AuthenticatedRequest extends Request {
  user?: TokenPayload;
}

export function createAuthMiddleware(
  tokenService: TokenService,
  userRepository: UserRepository,
): RequestHandler {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    const header = req.header('authorization');
    if (!header || !header.startsWith('Bearer ')) {
      next(new UnauthorizedError('Missing or invalid Authorization header'));
      return;
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      next(new UnauthorizedError('Missing or invalid Authorization header'));
      return;
    }

    const payload = tokenService.verify(token);
    if (!payload) {
      next(new UnauthorizedError('Invalid or expired token'));
      return;
    }

    const existingUser = userRepository.findById(payload.userId);
    if (!existingUser) {
      next(new UnauthorizedError('Invalid or expired token'));
      return;
    }

    req.user = { userId: existingUser.id, email: existingUser.email };
    next();
  };
}

export function requireAuthUser(req: AuthenticatedRequest): TokenPayload {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }
  return req.user;
}
