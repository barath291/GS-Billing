const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

interface RateEntry {
  failures: number;
  windowStart: number;
  lockedUntil: number;
}

const globalForRateLimit = globalThis as unknown as {
  __gsLoginRateLimit?: Map<string, RateEntry>;
};

const store = globalForRateLimit.__gsLoginRateLimit ?? new Map<string, RateEntry>();
globalForRateLimit.__gsLoginRateLimit = store;

export function checkLoginRateLimit(ip: string, now = Date.now()): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const entry = store.get(ip);
  if (!entry) {
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (entry.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000)
    };
  }

  if (now - entry.windowStart > WINDOW_MS) {
    store.delete(ip);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordLoginFailure(ip: string, now = Date.now()): {
  locked: boolean;
  retryAfterSeconds: number;
} {
  const existing = store.get(ip);
  if (!existing || now - existing.windowStart > WINDOW_MS) {
    store.set(ip, { failures: 1, windowStart: now, lockedUntil: 0 });
    return { locked: false, retryAfterSeconds: 0 };
  }

  const failures = existing.failures + 1;
  const lockedUntil = failures >= MAX_ATTEMPTS ? now + WINDOW_MS : 0;
  store.set(ip, { failures, windowStart: existing.windowStart, lockedUntil });

  return {
    locked: lockedUntil > 0,
    retryAfterSeconds: lockedUntil > 0 ? Math.ceil(WINDOW_MS / 1000) : 0
  };
}

export function clearLoginFailures(ip: string): void {
  store.delete(ip);
}
