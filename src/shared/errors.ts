export class AppError extends Error {
  readonly code: string;
  readonly userMessage: string | undefined;
  readonly httpStatus: number;

  constructor(code: string, message: string, userMessage?: string, httpStatus = 400) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.userMessage = userMessage;
    this.httpStatus = httpStatus;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, userMessage?: string) {
    super('VALIDATION', message, userMessage, 400);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden', userMessage?: string, code = 'FORBIDDEN') {
    super(code, message, userMessage, 403);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found', userMessage?: string, code = 'NOT_FOUND') {
    super(code, message, userMessage, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Conflict', userMessage?: string, code = 'CONFLICT') {
    super(code, message, userMessage, 409);
  }
}

export class ConfigurationError extends AppError {
  constructor(message: string) {
    super('CONFIGURATION', message, undefined, 500);
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
