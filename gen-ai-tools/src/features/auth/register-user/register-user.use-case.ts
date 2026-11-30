import { ConflictError } from '../../../domain/errors.js';
import { normalizeEmail, toPublicUser, type PublicUser } from '../../../domain/user.js';
import type { PasswordHasher, TokenService } from '../../../crosscut/ports/security.port.js';
import type { Clock, IdGenerator } from '../../../crosscut/ports/system.port.js';
import type { UserRepository } from '../../../crosscut/ports/user-repository.port.js';

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
}

export interface RegisterUserOutput {
  token: string;
  user: PublicUser;
}

export interface RegisterUserDeps {
  userRepository: UserRepository;
  passwordHasher: PasswordHasher;
  tokenService: TokenService;
  idGenerator: IdGenerator;
  clock: Clock;
}

export class RegisterUserUseCase {
  constructor(private readonly deps: RegisterUserDeps) {}

  async execute(input: RegisterUserInput): Promise<RegisterUserOutput> {
    const email = normalizeEmail(input.email);
    const existing = this.deps.userRepository.findByEmail(email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await this.deps.passwordHasher.hash(input.password);
    const user = {
      id: this.deps.idGenerator.next(),
      name: input.name.trim(),
      email,
      passwordHash,
      createdAt: this.deps.clock.nowIso(),
    };

    this.deps.userRepository.create(user);
    const token = this.deps.tokenService.sign({ userId: user.id, email: user.email });

    return { token, user: toPublicUser(user) };
  }
}
