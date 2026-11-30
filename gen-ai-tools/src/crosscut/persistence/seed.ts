import { createTaskEntity, type TaskStatus } from '../../domain/task.js';
import type { PasswordHasher } from '../ports/security.port.js';
import type { Clock, IdGenerator } from '../ports/system.port.js';
import type { TaskRepository } from '../ports/task-repository.port.js';
import type { UserRepository } from '../ports/user-repository.port.js';

export interface SeedDeps {
  userRepository: UserRepository;
  taskRepository: TaskRepository;
  passwordHasher: PasswordHasher;
  idGenerator: IdGenerator;
  clock: Clock;
}

function addDaysYyyyMmDd(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

interface DemoSeedAccount {
  name: string;
  email: string;
  password: string;
  tasks: Array<{
    title: string;
    description: string;
    status: TaskStatus;
    dueDate: string | null;
  }>;
}

export async function seedDemoData(deps: SeedDeps): Promise<void> {
  const accounts: DemoSeedAccount[] = [
    {
      name: 'Alice Demo',
      email: 'alice@example.com',
      password: 'password123',
      tasks: [
        {
          title: 'Review API architecture spec',
          description: 'Verify Clean Architecture boundaries and vertical slices.',
          status: 'done',
          dueDate: addDaysYyyyMmDd(-1),
        },
        {
          title: 'Finish Q4 sprint planning',
          description: 'Prioritize overdue bugs before adding new features.',
          status: 'in_progress',
          dueDate: addDaysYyyyMmDd(-2),
        },
        {
          title: 'Prepare release notes',
          description: 'Summarize endpoints, validation rules, and UI shortcuts.',
          status: 'todo',
          dueDate: addDaysYyyyMmDd(4),
        },
      ],
    },
    {
      name: 'Bob Demo',
      email: 'bob@example.com',
      password: 'password123',
      tasks: [
        {
          title: 'Audit database indexes',
          description: 'Confirm user_id + status and due_date indexes are in place.',
          status: 'todo',
          dueDate: addDaysYyyyMmDd(3),
        },
        {
          title: 'Document onboarding steps',
          description: 'Ensure a fresh clone starts with one command.',
          status: 'in_progress',
          dueDate: null,
        },
      ],
    },
  ];

  for (const account of accounts) {
    if (deps.userRepository.findByEmail(account.email)) {
      continue;
    }

    const nowIso = deps.clock.nowIso();
    const userId = deps.idGenerator.next();
    const passwordHash = await deps.passwordHasher.hash(account.password);

    deps.userRepository.create({
      id: userId,
      name: account.name,
      email: account.email,
      passwordHash,
      createdAt: nowIso,
    });

    for (const sample of account.tasks) {
      const task = createTaskEntity({
        id: deps.idGenerator.next(),
        userId,
        title: sample.title,
        description: sample.description,
        status: sample.status,
        dueDate: sample.dueDate,
        nowIso: deps.clock.nowIso(),
      });
      deps.taskRepository.create(task);
    }
  }
}
