import type { Clock } from '../ports/system.port.js';

export class SystemClock implements Clock {
  nowIso(): string {
    return new Date().toISOString();
  }
}
