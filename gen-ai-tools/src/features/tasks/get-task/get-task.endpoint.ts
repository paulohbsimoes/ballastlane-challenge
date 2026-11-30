import type { RequestHandler, Router } from 'express';
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from '../../../crosscut/http/auth.middleware.js';
import { parseParams } from '../../../crosscut/http/validate.middleware.js';
import { getTaskParamsSchema } from './get-task.schema.js';
import type { GetTaskUseCase } from './get-task.use-case.js';

export function getTaskEndpoint(
  router: Router,
  authMiddleware: RequestHandler,
  useCase: GetTaskUseCase,
): void {
  router.get('/api/tasks/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const params = parseParams(getTaskParamsSchema, req.params);
    const result = useCase.execute({
      userId: authUser.userId,
      taskId: params.id,
    });
    res.status(200).json(result);
  });
}
