import type { RequestHandler, Router } from 'express';
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from '../../../crosscut/http/auth.middleware.js';
import { parseQuery } from '../../../crosscut/http/validate.middleware.js';
import { listTasksQuerySchema } from './list-tasks.schema.js';
import type { ListTasksUseCase } from './list-tasks.use-case.js';

export function listTasksEndpoint(
  router: Router,
  authMiddleware: RequestHandler,
  useCase: ListTasksUseCase,
): void {
  router.get('/api/tasks', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const query = parseQuery(listTasksQuerySchema, req.query);
    const result = useCase.execute({
      userId: authUser.userId,
      status: query.status,
      search: query.search || undefined,
      sort: query.sort ?? 'created_at_desc',
      limit: query.limit ?? 50,
      offset: query.offset ?? 0,
    });
    res.status(200).json(result);
  });
}
