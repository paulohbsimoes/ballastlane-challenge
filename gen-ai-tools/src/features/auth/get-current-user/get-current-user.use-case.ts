import { UnauthorizedError } from '../../../domain/errors.js';
import { toPublicUser, type PublicUser } from '../../../domain/user.js';
import type { UserRepository } from '../../../crosscut/ports/user-repository.port.js';

export interface GetCurrentUserInput {
  userId: string;
}

export interface GetCurrentUserOutput {
  user: PublicUser;
}

export class GetCurrentUserUseCase {
  constructor(private readonly deps: { userRepository: UserRepository }) {}

  execute(input: GetCurrentUserInput): GetCurrentUserOutput {
    const user = this.deps.userRepository.findById(input.userId);
    if (!user) {
      throw new UnauthorizedError('Invalid or expired token');
    }
    return { user: toPublicUser(user) };
  }
}
