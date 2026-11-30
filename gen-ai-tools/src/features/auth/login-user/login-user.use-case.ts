import { UnauthorizedError } from '../../../domain/errors.js';
import { normalizeEmail, toPublicUser, type PublicUser } from '../../../domain/user.js';
import type { PasswordHasher, TokenService } from '../../../crosscut/ports/security.port.js';
import type { UserRepository } from '../../../crosscut/ports/user-repository.port.js';

export interface LoginUserInput {
  email: string;
  password: string;
}

export interface LoginUserOutput {
  token: string;
  user: PublicUser;
}

export interface LoginUserDeps {
  userRepository: UserRepository;
  passwordHasher: PasswordHasher;
  tokenService: TokenService;
}

export class LoginUserUseCase {
  constructor(private readonly deps: LoginUserDeps) {}

  async execute(input: LoginUserInput): Promise<LoginUserOutput> {
    const email = normalizeEmail(input.email);
    const user = this.deps.userRepository.findByEmail(email);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await this.deps.passwordHasher.verify(input.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const token = this.deps.tokenService.sign({ userId: user.id, email: user.email });
    return { token, user: toPublicUser(user) };
  }
}
