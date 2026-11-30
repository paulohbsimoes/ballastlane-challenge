import { z } from 'zod';
import { isValidCalendarDate, TASK_STATUSES } from '../../../domain/task.js';

const dueDateSchema = z
  .string()
  .refine(isValidCalendarDate, 'Must be a valid YYYY-MM-DD calendar date')
  .nullable();

export const createTaskSchema = z.object({
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters'),
  description: z.string().max(2000, 'Description must be at most 2000 characters').optional(),
  status: z.enum(TASK_STATUSES).optional(),
  due_date: dueDateSchema.optional(),
});
