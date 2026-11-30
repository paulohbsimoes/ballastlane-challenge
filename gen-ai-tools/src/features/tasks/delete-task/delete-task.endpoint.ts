import type { RequestHandler, Router } from 'express';
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from '../../../crosscut/http/auth.middleware.js';
import { parseParams } from '../../../crosscut/http/validate.middleware.js';
import { deleteTaskParamsSchema } from './delete-task.schema.js';
import type { DeleteTaskUseCase } from './delete-task.use-case.js';

export function deleteTaskEndpoint(
  router: Router,
  authMiddleware: RequestHandler,
  useCase: DeleteTaskUseCase,
): void {
  router.delete('/api/tasks/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const params = parseParams(deleteTaskParamsSchema, req.params);
    useCase.execute({
      userId: authUser.userId,
      taskId: params.id,
    });
    res.status(204).send();
  });
}
