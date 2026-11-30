import type { Router } from 'express';
import { parseBody } from '../../../crosscut/http/validate.middleware.js';
import { loginUserSchema } from './login-user.schema.js';
import type { LoginUserUseCase } from './login-user.use-case.js';

export function loginUserEndpoint(router: Router, useCase: LoginUserUseCase): void {
  router.post('/api/auth/login', async (req, res) => {
    const input = parseBody(loginUserSchema, req.body);
    const result = await useCase.execute(input);
    res.status(200).json(result);
  });
}
