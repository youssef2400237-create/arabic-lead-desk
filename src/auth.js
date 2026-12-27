import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const digest = (text) => createHash('sha256').update(text).digest();

export const sameSecret = (given, expected) => timingSafeEqual(digest(given), digest(expected));

export function createSessions({ hours = 8, now = Date.now } = {}) {
  const sessions = new Map();
  const key = (token) => digest(token).toString('hex');
  return {
    open() {
      const token = randomBytes(32).toString('base64url');
      sessions.set(key(token), now() + hours * 3_600_000);
      return token;
    },
    isOpen(token) {
      return Boolean(token) && (sessions.get(key(token)) ?? 0) > now();
    },
    close(token) {
      if (token) sessions.delete(key(token));
    },
  };
}

export function createLimiter({ max, minutes, now = Date.now }) {
  const tries = new Map();
  return (address) => {
    const start = now() - minutes * 60_000;
    if (tries.size > 1000) {
      for (const [key, times] of tries) if (times.at(-1) <= start) tries.delete(key);
    }
    const recent = (tries.get(address) ?? []).filter((time) => time > start);
    const allowed = recent.length < max;
    if (allowed) recent.push(now());
    tries.set(address, recent);
    return allowed;
  };
}

export function readCookie(req, name) {
  const found = (req.headers.cookie ?? '').split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return found ? found.slice(name.length + 1) : '';
}
