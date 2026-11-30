export type FieldErrors = Record<string, string[]>;

interface ApiErrorOptions {
  status: number;
  title: string;
  detail?: string;
  fieldErrors?: FieldErrors;
  isNetworkError?: boolean;
  isAborted?: boolean;
}

export class ApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail?: string;
  readonly fieldErrors: FieldErrors;
  readonly isNetworkError: boolean;
  readonly isAborted: boolean;

  constructor(options: ApiErrorOptions) {
    const primaryMessage = options.detail?.trim() || options.title.trim() || defaultStatusMessage(options.status);
    super(primaryMessage);
    this.name = 'ApiError';
    this.status = options.status;
    this.title = options.title;
    this.detail = options.detail;
    this.fieldErrors = options.fieldErrors ?? {};
    this.isNetworkError = options.isNetworkError ?? false;
    this.isAborted = options.isAborted ?? false;
  }

  firstFieldError(field: string): string | undefined {
    return this.fieldErrors[field.toLowerCase()]?.[0];
  }
}

interface RawProblemDetails {
  title?: unknown;
  detail?: unknown;
  status?: unknown;
  errors?: unknown;
}

export function defaultStatusMessage(status: number): string {
  switch (status) {
    case 400:
      return 'Please check your input and try again.';
    case 401:
      return 'Authentication is required. Please sign in again.';
    case 403:
      return 'You do not have permission to perform this action.';
    case 404:
      return 'The requested item was not found.';
    case 409:
      return 'This action conflicts with existing data.';
    case 502:
      return 'The movie search provider returned an invalid response.';
    case 503:
      return 'The service is temporarily unavailable.';
    case 504:
      return 'The request timed out. Please try again.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

function normalizeFieldErrors(rawErrors: unknown): FieldErrors {
  if (!rawErrors || typeof rawErrors !== 'object' || Array.isArray(rawErrors)) {
    return {};
  }

  const normalized: FieldErrors = {};
  for (const [key, value] of Object.entries(rawErrors as Record<string, unknown>)) {
    const lowerKey = key.toLowerCase();
    if (Array.isArray(value)) {
      const messages = value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
      if (messages.length > 0) {
        normalized[lowerKey] = messages;
      }
    } else if (typeof value === 'string' && value.trim().length > 0) {
      normalized[lowerKey] = [value];
    }
  }

  return normalized;
}

export async function parseApiError(response: Response): Promise<ApiError> {
  const status = response.status;
  const fallback = defaultStatusMessage(status);

  const rawText = await response.text().catch(() => '');
  if (!rawText.trim()) {
    return new ApiError({ status, title: fallback });
  }

  try {
    const parsed = JSON.parse(rawText) as RawProblemDetails;
    const title = typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : fallback;
    const detail = typeof parsed.detail === 'string' && parsed.detail.trim() ? parsed.detail.trim() : undefined;
    const fieldErrors = normalizeFieldErrors(parsed.errors);
    return new ApiError({ status, title, detail, fieldErrors });
  } catch {
    return new ApiError({ status, title: fallback });
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}
