import { z } from 'zod';
import { isValidCalendarDate, TASK_STATUSES } from '../../../domain/task.js';

export const updateTaskParamsSchema = z.object({
  id: z.string().uuid('Task id must be a valid UUID'),
});

const titleField = z
  .string()
  .trim()
  .min(1, 'Title is required')
  .max(200, 'Title must be at most 200 characters');

const descriptionField = z.string().max(2000, 'Description must be at most 2000 characters');
const statusField = z.enum(TASK_STATUSES);
const dueDateField = z
  .string()
  .refine(isValidCalendarDate, 'Must be a valid YYYY-MM-DD calendar date')
  .nullable();

export const putTaskSchema = z.object({
  title: titleField,
  description: descriptionField,
  status: statusField,
  due_date: dueDateField,
});

export const patchTaskSchema = z
  .object({
    title: titleField.optional(),
    description: descriptionField.optional(),
    status: statusField.optional(),
    due_date: dueDateField.optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.status !== undefined ||
      data.due_date !== undefined,
    { message: 'At least one field must be provided to update' },
  );
