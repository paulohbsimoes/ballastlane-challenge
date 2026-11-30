import { NotFoundError } from '../../../domain/errors.js';
import type { TaskRepository } from '../../../crosscut/ports/task-repository.port.js';

export interface DeleteTaskInput {
  userId: string;
  taskId: string;
}

export class DeleteTaskUseCase {
  constructor(private readonly deps: { taskRepository: TaskRepository }) {}

  execute(input: DeleteTaskInput): void {
    const deleted = this.deps.taskRepository.deleteForUser(input.taskId, input.userId);
    if (!deleted) {
      throw new NotFoundError('Task not found');
    }
  }
}
