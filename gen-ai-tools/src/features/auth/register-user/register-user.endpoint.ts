import type { Router } from 'express';
import { parseBody } from '../../../crosscut/http/validate.middleware.js';
import { registerUserSchema } from './register-user.schema.js';
import type { RegisterUserUseCase } from './register-user.use-case.js';

export function registerUserEndpoint(router: Router, useCase: RegisterUserUseCase): void {
  router.post('/api/auth/register', async (req, res) => {
    const input = parseBody(registerUserSchema, req.body);
    const result = await useCase.execute(input);
    res.status(201).json(result);
  });
}
