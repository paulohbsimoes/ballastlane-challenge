import type { ZodType } from 'zod';

export function parseBody<T>(schema: ZodType<T>, raw: unknown): T {
  return schema.parse(raw);
}

export function parseQuery<T>(schema: ZodType<T>, raw: unknown): T {
  return schema.parse(raw);
}

export function parseParams<T>(schema: ZodType<T>, raw: unknown): T {
  return schema.parse(raw);
}
