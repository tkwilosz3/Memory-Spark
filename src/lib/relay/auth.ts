import { RelaySession } from "./types";

// Passcode sessions, not accounts. The family passcode gates a contribution
// mailbox — modest ambitions, honestly held: server-side sessions plus
// never-publicly-addressable media are the real privacy line.

export const SESSION_COOKIE = "ms_family_session";
export const SESSION_TTL_MS = 30 * 24 * 3600e3; // a month; family, not a bank

/** Constant-time-ish comparison so the passcode isn't timing-probeable. */
export function passcodeMatches(supplied: string, expected: string): boolean {
  if (!expected) return false; // no passcode configured → nothing unlocks
  const a = supplied.normalize().trim();
  const b = expected.normalize().trim();
  let diff = a.length === b.length ? 0 : 1;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export function makeSession(
  token: string,
  now: string,
  role: "family" | "caregiver" = "family"
): RelaySession {
  return {
    token,
    expiresAt: new Date(new Date(now).getTime() + SESSION_TTL_MS).toISOString(),
    role,
  };
}

export function sessionValid(session: RelaySession | null, now: string): boolean {
  return !!session && session.expiresAt > now;
}
