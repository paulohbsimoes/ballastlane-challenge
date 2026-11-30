import type { RequestHandler, Router } from 'express';
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from '../../../crosscut/http/auth.middleware.js';
import type { GetCurrentUserUseCase } from './get-current-user.use-case.js';

export function getCurrentUserEndpoint(
  router: Router,
  authMiddleware: RequestHandler,
  useCase: GetCurrentUserUseCase,
): void {
  router.get('/api/auth/me', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const result = useCase.execute({ userId: authUser.userId });
    res.status(200).json(result);
  });
}
