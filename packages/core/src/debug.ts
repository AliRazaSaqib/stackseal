/**
 * Structured debug events (`--debug`). Events carry names, counts and
 * timings only: never file contents, finding evidence or environment values.
 * Without a sink every call is a no-op.
 */
export type DebugEvent = Record<string, string | number | boolean | undefined>;

let sink: ((event: DebugEvent) => void) | undefined;

export function setDebugSink(fn: ((event: DebugEvent) => void) | undefined): void {
  sink = fn;
}

export function debugEnabled(): boolean {
  return sink !== undefined;
}

export function debug(event: string, data: DebugEvent = {}): void {
  sink?.({ t: new Date().toISOString(), event, ...data });
}

/** Runs `fn` and emits `event` with its duration. */
export async function timed<T>(
  event: string,
  fn: () => Promise<T>,
  data: DebugEvent = {},
): Promise<T> {
  if (!sink) return fn();
  const start = performance.now();
  try {
    return await fn();
  } finally {
    debug(event, { ...data, ms: Math.round((performance.now() - start) * 100) / 100 });
  }
}
