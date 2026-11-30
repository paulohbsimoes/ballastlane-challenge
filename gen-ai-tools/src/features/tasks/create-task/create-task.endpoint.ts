import type { RequestHandler, Router } from 'express';
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from '../../../crosscut/http/auth.middleware.js';
import { parseBody } from '../../../crosscut/http/validate.middleware.js';
import { createTaskSchema } from './create-task.schema.js';
import type { CreateTaskUseCase } from './create-task.use-case.js';

export function createTaskEndpoint(
  router: Router,
  authMiddleware: RequestHandler,
  useCase: CreateTaskUseCase,
): void {
  router.post('/api/tasks', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const body = parseBody(createTaskSchema, req.body);
    const result = useCase.execute({
      userId: authUser.userId,
      title: body.title,
      description: body.description,
      status: body.status,
      dueDate: body.due_date,
    });
    res.status(201).json(result);
  });
}
