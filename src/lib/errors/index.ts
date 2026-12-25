export type ErrorCode =
  | 'VALIDATION'
  | 'UNAUTHENTICATED'
  | 'CONSENT_REQUIRED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'FORBIDDEN'
  | 'PLAN_REQUIRED'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMITED'
  | 'CONFIG_ERROR'
  | 'INTERNAL';

export interface ActionError {
  code: ErrorCode;
  message: string;
  fieldErrors?: Record<string, string[]>;
  requestId: string;
}

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError };

export class OrbitError extends Error {
  readonly code: ErrorCode;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(code: ErrorCode, message: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.name = 'OrbitError';
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

interface PostgresLikeError {
  code?: string;
  message?: string;
}

export function mapDatabaseError(err: unknown): OrbitError {
  if (err instanceof OrbitError) return err;

  const pg = err as PostgresLikeError | null;
  const code = pg?.code;
  const message = pg?.message ?? '';

  if (code === '28000') {
    return new OrbitError('UNAUTHENTICATED', 'Please sign in to continue.');
  }
  if (code === '23505') {
    return new OrbitError('CONFLICT', 'A matching record already exists.');
  }
  if (code === '23503') {
    return new OrbitError('NOT_FOUND', 'The referenced item could not be found.');
  }
  if (code === '23514' || code === '22P02') {
    return new OrbitError('VALIDATION', 'Please check the values you entered.');
  }
  if (code === '42501') {
    return new OrbitError('FORBIDDEN', 'You do not have permission to perform this action.');
  }
  if (code === 'P0001') {
    if (message.includes('quota_exceeded')) {
      return new OrbitError('QUOTA_EXCEEDED', 'You have reached the usage limit for your current plan.');
    }
    if (message.includes('plan_required')) {
      return new OrbitError('PLAN_REQUIRED', 'This feature requires an upgraded plan.');
    }
  }
  if (code === 'P0002') {
    return new OrbitError('NOT_FOUND', 'Record not found.');
  }

  return new OrbitError('INTERNAL', 'Something went wrong. Please try again.');
}
