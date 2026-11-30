export interface Clock {
  nowIso(): string;
}

export interface IdGenerator {
  next(): string;
}
