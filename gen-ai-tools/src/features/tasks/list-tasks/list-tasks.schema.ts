import { z } from 'zod';
import { TASK_STATUSES } from '../../../domain/task.js';
import { TASK_SORT_OPTIONS } from '../../../crosscut/ports/task-repository.port.js';

export const listTasksQuerySchema = z.object({
  status: z.enum(TASK_STATUSES).optional(),
  search: z.string().trim().max(100, 'Search must be at most 100 characters').optional(),
  sort: z.enum(TASK_SORT_OPTIONS).default('created_at_desc'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
