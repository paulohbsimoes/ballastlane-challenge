import { randomUUID } from 'node:crypto';
import type { IdGenerator } from '../ports/system.port.js';

export class UuidGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}
