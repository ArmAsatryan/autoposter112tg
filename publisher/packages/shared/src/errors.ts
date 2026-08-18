import type { ErrorCode } from "./enums.js";

export class AppError extends Error {
  readonly code: ErrorCode | string;
  readonly status: number;
  readonly details?: unknown;
  readonly retryable: boolean;

  constructor(options: {
    code: ErrorCode | string;
    message: string;
    status?: number;
    details?: unknown;
    retryable?: boolean;
  }) {
    super(options.message);
    this.name = "AppError";
    this.code = options.code;
    this.status = options.status ?? 400;
    this.details = options.details;
    this.retryable = options.retryable ?? false;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super({ code: "AUTH_REQUIRED", message, status: 401 });
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have access to this resource") {
    super({ code: "FORBIDDEN", message, status: 403 });
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super({ code: "NOT_FOUND", message, status: 404 });
    this.name = "NotFoundError";
  }
}
