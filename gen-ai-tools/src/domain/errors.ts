export interface ErrorDetail {
  field: string;
  message: string;
}

export class DomainError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

export class DomainValidationError extends DomainError {
  public readonly details?: ErrorDetail[];

  constructor(message = 'Request validation failed', details?: ErrorDetail[]) {
    super('VALIDATION_ERROR', message);
    this.details = details;
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = 'Authentication required') {
    super('UNAUTHORIZED', message);
  }
}

export class NotFoundError extends DomainError {
  constructor(message = 'Resource not found') {
    super('NOT_FOUND', message);
  }
}

export class ConflictError extends DomainError {
  constructor(message = 'Resource conflict') {
    super('CONFLICT', message);
  }
}
