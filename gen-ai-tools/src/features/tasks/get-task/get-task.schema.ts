import { z } from 'zod';

export const getTaskParamsSchema = z.object({
  id: z.string().uuid('Task id must be a valid UUID'),
});
