import type { RequestHandler, Router } from 'express';
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from '../../../crosscut/http/auth.middleware.js';
import { parseBody, parseParams } from '../../../crosscut/http/validate.middleware.js';
import { patchTaskSchema, putTaskSchema, updateTaskParamsSchema } from './update-task.schema.js';
import type { UpdateTaskUseCase } from './update-task.use-case.js';

export function updateTaskEndpoint(
  router: Router,
  authMiddleware: RequestHandler,
  useCase: UpdateTaskUseCase,
): void {
  router.put('/api/tasks/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const params = parseParams(updateTaskParamsSchema, req.params);
    const body = parseBody(putTaskSchema, req.body);
    const result = useCase.execute({
      userId: authUser.userId,
      taskId: params.id,
      title: body.title,
      description: body.description,
      status: body.status,
      dueDate: body.due_date,
    });
    res.status(200).json(result);
  });

  router.patch('/api/tasks/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const params = parseParams(updateTaskParamsSchema, req.params);
    const body = parseBody(patchTaskSchema, req.body);
    const result = useCase.execute({
      userId: authUser.userId,
      taskId: params.id,
      title: body.title,
      description: body.description,
      status: body.status,
      dueDate: body.due_date,
    });
    res.status(200).json(result);
  });
}
