import { NotFoundError } from '../../../domain/errors.js';
import { toTaskDto, type TaskDto } from '../../../domain/task.js';
import type { TaskRepository } from '../../../crosscut/ports/task-repository.port.js';

export interface GetTaskInput {
  userId: string;
  taskId: string;
}

export interface GetTaskOutput {
  data: TaskDto;
}

export class GetTaskUseCase {
  constructor(private readonly deps: { taskRepository: TaskRepository }) {}

  execute(input: GetTaskInput): GetTaskOutput {
    const task = this.deps.taskRepository.findByIdForUser(input.taskId, input.userId);
    if (!task) {
      throw new NotFoundError('Task not found');
    }
    return { data: toTaskDto(task) };
  }
}
