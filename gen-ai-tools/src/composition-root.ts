import type { Express } from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { loadConfig, type AppConfig } from './crosscut/config.js';
import { createAuthMiddleware } from './crosscut/http/auth.middleware.js';
import { createHttpApp, PUBLIC_DIR } from './crosscut/http/create-http-app.js';
import { apiNotFoundHandler, errorHandler } from './crosscut/http/error-handler.js';
import { openDatabase } from './crosscut/persistence/database.js';
import { seedDemoData } from './crosscut/persistence/seed.js';
import { SqliteTaskRepository } from './crosscut/persistence/sqlite-task.repository.js';
import { SqliteUserRepository } from './crosscut/persistence/sqlite-user.repository.js';
import { JwtTokenService } from './crosscut/security/jwt-token-service.js';
import { ScryptPasswordHasher } from './crosscut/security/scrypt-password-hasher.js';
import { SystemClock } from './crosscut/system/system-clock.js';
import { UuidGenerator } from './crosscut/system/uuid-generator.js';
import { getCurrentUserEndpoint } from './features/auth/get-current-user/get-current-user.endpoint.js';
import { GetCurrentUserUseCase } from './features/auth/get-current-user/get-current-user.use-case.js';
import { loginUserEndpoint } from './features/auth/login-user/login-user.endpoint.js';
import { LoginUserUseCase } from './features/auth/login-user/login-user.use-case.js';
import { registerUserEndpoint } from './features/auth/register-user/register-user.endpoint.js';
import { RegisterUserUseCase } from './features/auth/register-user/register-user.use-case.js';
import { createTaskEndpoint } from './features/tasks/create-task/create-task.endpoint.js';
import { CreateTaskUseCase } from './features/tasks/create-task/create-task.use-case.js';
import { deleteTaskEndpoint } from './features/tasks/delete-task/delete-task.endpoint.js';
import { DeleteTaskUseCase } from './features/tasks/delete-task/delete-task.use-case.js';
import { getTaskEndpoint } from './features/tasks/get-task/get-task.endpoint.js';
import { GetTaskUseCase } from './features/tasks/get-task/get-task.use-case.js';
import { listTasksEndpoint } from './features/tasks/list-tasks/list-tasks.endpoint.js';
import { ListTasksUseCase } from './features/tasks/list-tasks/list-tasks.use-case.js';
import { updateTaskEndpoint } from './features/tasks/update-task/update-task.endpoint.js';
import { UpdateTaskUseCase } from './features/tasks/update-task/update-task.use-case.js';

export interface CreateAppOptions {
  config?: Partial<AppConfig>;
}

export interface ComposedApp {
  app: Express;
  db: DatabaseSync;
  config: AppConfig;
  close: () => void;
}

export async function createApp(options: CreateAppOptions = {}): Promise<ComposedApp> {
  const config = loadConfig(process.env, options.config);

  const db = openDatabase(config.dbPath);

  try {
    // Outer adapters
    const userRepository = new SqliteUserRepository(db);
    const taskRepository = new SqliteTaskRepository(db);
    const passwordHasher = new ScryptPasswordHasher();
    const tokenService = new JwtTokenService(config.jwtSecret, config.jwtExpiresIn);
    const clock = new SystemClock();
    const idGenerator = new UuidGenerator();

    if (config.seedDemoData) {
      await seedDemoData({
        userRepository,
        taskRepository,
        passwordHasher,
        idGenerator,
        clock,
      });
    }

    // Use cases
    const registerUserUseCase = new RegisterUserUseCase({
      userRepository,
      passwordHasher,
      tokenService,
      idGenerator,
      clock,
    });
    const loginUserUseCase = new LoginUserUseCase({
      userRepository,
      passwordHasher,
      tokenService,
    });
    const getCurrentUserUseCase = new GetCurrentUserUseCase({ userRepository });

    const createTaskUseCase = new CreateTaskUseCase({ taskRepository, idGenerator, clock });
    const listTasksUseCase = new ListTasksUseCase({ taskRepository });
    const getTaskUseCase = new GetTaskUseCase({ taskRepository });
    const updateTaskUseCase = new UpdateTaskUseCase({ taskRepository, clock });
    const deleteTaskUseCase = new DeleteTaskUseCase({ taskRepository });

    // HTTP delivery adapter
    const app = createHttpApp();
    const authMiddleware = createAuthMiddleware(tokenService, userRepository);

    registerUserEndpoint(app, registerUserUseCase);
    loginUserEndpoint(app, loginUserUseCase);
    getCurrentUserEndpoint(app, authMiddleware, getCurrentUserUseCase);

    createTaskEndpoint(app, authMiddleware, createTaskUseCase);
    listTasksEndpoint(app, authMiddleware, listTasksUseCase);
    getTaskEndpoint(app, authMiddleware, getTaskUseCase);
    updateTaskEndpoint(app, authMiddleware, updateTaskUseCase);
    deleteTaskEndpoint(app, authMiddleware, deleteTaskUseCase);

    app.use('/api', apiNotFoundHandler);

    // Non-API GET fallback to Alpine.js SPA shell
    const indexHtmlPath = path.join(PUBLIC_DIR, 'index.html');
    app.get('/{*splat}', (_req, res, next) => {
      if (existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
        return;
      }
      next();
    });

    app.use(errorHandler);

    let closed = false;
    return {
      app,
      db,
      config,
      close: () => {
        if (closed) return;
        closed = true;
        db.close();
      },
    };
  } catch (err) {
    db.close();
    throw err;
  }
}
