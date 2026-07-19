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
  return match ? decodeURIComponent(match[1]) : null;
}

/** The one gate every relay route passes through. */
export async function requireSession(req: Request): Promise<boolean> {
  const token = sessionTokenFrom(req);
  if (!token) return false;
  const session = await relayStore().getSession(token);
  return sessionValid(session, new Date().toISOString());
}

export const unauthorized = () =>
  Response.json({ error: "unauthorized" }, { status: 401 });
