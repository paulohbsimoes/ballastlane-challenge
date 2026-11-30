import { describe, expect, it } from 'vitest';
import { RegisterUserUseCase } from '../../../src/features/auth/register-user/register-user.use-case.js';
import { LoginUserUseCase } from '../../../src/features/auth/login-user/login-user.use-case.js';
import { GetCurrentUserUseCase } from '../../../src/features/auth/get-current-user/get-current-user.use-case.js';
import { ConflictError, UnauthorizedError } from '../../../src/domain/errors.js';
import type { User } from '../../../src/domain/user.js';
import type { UserRepository } from '../../../src/crosscut/ports/user-repository.port.js';
import type { PasswordHasher, TokenService } from '../../../src/crosscut/ports/security.port.js';

function createFakes() {
  const users: User[] = [];
  let seq = 0;

  const userRepository: UserRepository = {
    findByEmail: (email) => users.find((u) => u.email === email) ?? null,
    findById: (id) => users.find((u) => u.id === id) ?? null,
    create: (user) => {
      users.push(user);
    },
  };

  const passwordHasher: PasswordHasher = {
    hash: async (plain) => `hashed:${plain}`,
    verify: async (plain, stored) => stored === `hashed:${plain}`,
  };

  const tokenService: TokenService = {
    sign: (payload) => `token:${payload.userId}`,
    verify: () => null,
  };

  const idGenerator = { next: () => `user-${++seq}` };
  const clock = { nowIso: () => '2026-11-30T12:00:00.000Z' };

  return { userRepository, passwordHasher, tokenService, idGenerator, clock };
}

describe('Auth vertical slice use cases', () => {
  it('registers a user with normalized email and rejects duplicate emails case-insensitively', async () => {
    const fakes = createFakes();
    const register = new RegisterUserUseCase(fakes);

    const result = await register.execute({
      name: '  Alice  ',
      email: '  Alice@Example.COM ',
      password: 'password123',
    });

    expect(result).toEqual({
      token: 'token:user-1',
      user: {
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        created_at: '2026-11-30T12:00:00.000Z',
      },
    });

    await expect(
      register.execute({
        name: 'Alice 2',
        email: 'ALICE@example.com',
        password: 'password123',
      }),
    ).rejects.toThrow(ConflictError);
  });

  it('logs in valid user and returns identical UnauthorizedError for unknown email or wrong password', async () => {
    const fakes = createFakes();
    const register = new RegisterUserUseCase(fakes);
    const login = new LoginUserUseCase(fakes);

    await register.execute({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
    });

    const loggedIn = await login.execute({
      email: 'ALICE@example.com',
      password: 'password123',
    });
    expect(loggedIn.token).toBe('token:user-1');
    expect(loggedIn.user.email).toBe('alice@example.com');

    await expect(
      login.execute({ email: 'nobody@example.com', password: 'password123' }),
    ).rejects.toThrow(new UnauthorizedError('Invalid email or password'));

    await expect(
      login.execute({ email: 'alice@example.com', password: 'wrong' }),
    ).rejects.toThrow(new UnauthorizedError('Invalid email or password'));
  });

  it('returns current user or throws UnauthorizedError if missing', async () => {
    const fakes = createFakes();
    const register = new RegisterUserUseCase(fakes);
    const getMe = new GetCurrentUserUseCase(fakes);

    await register.execute({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
    });

    const found = getMe.execute({ userId: 'user-1' });
    expect(found.user.email).toBe('alice@example.com');

    expect(() => getMe.execute({ userId: 'missing' })).toThrow(UnauthorizedError);
  });
});
