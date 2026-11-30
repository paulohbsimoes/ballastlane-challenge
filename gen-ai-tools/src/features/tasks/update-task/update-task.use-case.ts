import { NotFoundError } from '../../../domain/errors.js';
import { applyTaskUpdate, toTaskDto, type TaskDto, type TaskStatus } from '../../../domain/task.js';
import type { Clock } from '../../../crosscut/ports/system.port.js';
import type { TaskRepository } from '../../../crosscut/ports/task-repository.port.js';

export interface UpdateTaskInput {
  userId: string;
  taskId: string;
  title?: string;
  description?: string;
  status?: TaskStatus;
  dueDate?: string | null;
}

export interface UpdateTaskOutput {
  data: TaskDto;
}

export interface UpdateTaskDeps {
  taskRepository: TaskRepository;
  clock: Clock;
}

export class UpdateTaskUseCase {
  constructor(private readonly deps: UpdateTaskDeps) {}

  execute(input: UpdateTaskInput): UpdateTaskOutput {
    const existing = this.deps.taskRepository.findByIdForUser(input.taskId, input.userId);
    if (!existing) {
      throw new NotFoundError('Task not found');
    }

    const updated = applyTaskUpdate(
      existing,
      {
        title: input.title,
        description: input.description,
        status: input.status,
        dueDate: input.dueDate,
      },
      this.deps.clock.nowIso(),
    );

    const saved = this.deps.taskRepository.updateForUser(updated);
    if (!saved) {
      throw new NotFoundError('Task not found');
    }

    return { data: toTaskDto(updated) };
  }
}
