import { newId } from "@/lib/id";

export type ApiErrorBody = {
  code: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
  requestId: string;
};

export class AppError extends Error {
  code: string;
  status: number;
  fieldErrors?: Record<string, string[]>;
  requestId: string;

  constructor(
    code: string,
    message: string,
    status = 400,
    fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.code = code;
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.requestId = newId();
  }

  toJSON(): ApiErrorBody {
    return {
      code: this.code,
      message: this.message,
      fieldErrors: this.fieldErrors,
      requestId: this.requestId,
    };
  }
}

export function notFound(): AppError {
  return new AppError("NOT_FOUND", "Not found", 404);
}

export function unauthorized(): AppError {
  return new AppError("UNAUTHORIZED", "Sign in required", 401);
}

export function forbidden(): AppError {
  return new AppError("FORBIDDEN", "You do not have permission", 403);
}
