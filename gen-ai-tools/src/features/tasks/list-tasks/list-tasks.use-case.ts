import { toTaskDto, type TaskDto, type TaskStatus } from '../../../domain/task.js';
import type { TaskRepository, TaskSortOption } from '../../../crosscut/ports/task-repository.port.js';

export interface ListTasksInput {
  userId: string;
  status?: TaskStatus;
  search?: string;
  sort: TaskSortOption;
  limit: number;
  offset: number;
}

export interface ListTasksOutput {
  data: TaskDto[];
  meta: {
    total: number;
    limit: number;
    offset: number;
  };
}

export class ListTasksUseCase {
  constructor(private readonly deps: { taskRepository: TaskRepository }) {}

  execute(input: ListTasksInput): ListTasksOutput {
    const { items, total } = this.deps.taskRepository.listForUser(input);
    return {
      data: items.map(toTaskDto),
      meta: {
        total,
        limit: input.limit,
        offset: input.offset,
      },
    };
  }
}
