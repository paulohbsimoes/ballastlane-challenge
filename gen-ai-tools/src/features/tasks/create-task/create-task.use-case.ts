import { createTaskEntity, toTaskDto, type TaskDto, type TaskStatus } from '../../../domain/task.js';
import type { Clock, IdGenerator } from '../../../crosscut/ports/system.port.js';
import type { TaskRepository } from '../../../crosscut/ports/task-repository.port.js';

export interface CreateTaskInput {
  userId: string;
  title: string;
  description?: string;
  status?: TaskStatus;
  dueDate?: string | null;
}

export interface CreateTaskOutput {
  data: TaskDto;
}

export interface CreateTaskDeps {
  taskRepository: TaskRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

export class CreateTaskUseCase {
  constructor(private readonly deps: CreateTaskDeps) {}

  execute(input: CreateTaskInput): CreateTaskOutput {
    const task = createTaskEntity({
      id: this.deps.idGenerator.next(),
      userId: input.userId,
      title: input.title,
      description: input.description,
      status: input.status,
      dueDate: input.dueDate,
      nowIso: this.deps.clock.nowIso(),
    });
    this.deps.taskRepository.create(task);
    return { data: toTaskDto(task) };
  }
}
