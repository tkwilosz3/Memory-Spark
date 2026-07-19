import { MemoryRelayStore, RelayStore } from "./store";
import { VendorRelayStore } from "./vendor";
import { SESSION_COOKIE, sessionValid } from "./auth";

// Server-side wiring for the relay routes. Vendor credentials present →
// production store; otherwise an in-memory store so local dev and CI work
// with zero accounts. Config lives in env only — never in the repo.

declare global {
  // eslint-disable-next-line no-var
  var __msRelayStore: RelayStore | undefined;
}

let testStore: RelayStore | null = null;

export function relayStore(): RelayStore {
  if (testStore) return testStore;
  if (!globalThis.__msRelayStore) {
    const hasVendor =
      !!process.env.UPSTASH_REDIS_REST_URL && !!process.env.BLOB_READ_WRITE_TOKEN;
    globalThis.__msRelayStore = hasVendor ? new VendorRelayStore() : new MemoryRelayStore();
  }
  return globalThis.__msRelayStore;
}

export function _setStoreForTests(store: RelayStore | null): void {
  testStore = store;
}

export function familyPasscode(): string {
  return process.env.FAMILY_PASSCODE ?? "";
}

/** Optional stronger trust boundary: when set, approval-side routes (queue,
 *  approve, decline, sync, media) require a session opened with THIS passcode.
 *  Unset (the family default), one shared passcode is the whole boundary. */
export function caregiverPasscode(): string {
  return process.env.CAREGIVER_PASSCODE ?? "";
}

/** Names offered on the contributor picker; comma-separated env, never repo. */
export function familyRoster(): string[] {
  return (process.env.FAMILY_ROSTER ?? "")
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);
}

export function sessionTokenFrom(req: Request): string | null {
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null; // malformed percent-encoding in a hostile cookie ≠ a 500
  }
}

/** The one gate every relay route passes through. `caregiver: true` routes
 *  additionally require the caregiver role — but only when a caregiver
 *  passcode is actually configured; otherwise the family passcode is the
 *  single trust boundary by design (V3 decision 2: family, not accounts). */
export async function requireSession(
  req: Request,
  opts: { caregiver?: boolean } = {}
): Promise<boolean> {
  const token = sessionTokenFrom(req);
  if (!token) return false;
  const session = await relayStore().getSession(token);
  if (!sessionValid(session, new Date().toISOString())) return false;
  if (opts.caregiver && caregiverPasscode()) {
    return session!.role === "caregiver";
  }
  return true;
}

export const unauthorized = () =>
  Response.json({ error: "unauthorized" }, { status: 401 });
