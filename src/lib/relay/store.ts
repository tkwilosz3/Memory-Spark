import { RelayItem, RelaySession } from "./types";

// The vendor boundary. Everything above this interface — routes, approval
// logic, tests — never knows whether bytes live in Vercel Blob, Upstash, or
// a Map. Media is retrievable ONLY through getBlob (served by a gated API
// route); no implementation may hand out a public URL.

export interface RelayBlob {
  bytes: Uint8Array;
  mimeType: string;
}

export interface RelayStore {
  putItem(item: RelayItem): Promise<void>;
  getItem(id: string): Promise<RelayItem | null>;
  listItems(): Promise<RelayItem[]>;
  deleteItem(id: string): Promise<void>;

  putBlob(id: string, blob: RelayBlob): Promise<void>;
  getBlob(id: string): Promise<RelayBlob | null>;
  deleteBlob(id: string): Promise<void>;

  putSession(session: RelaySession): Promise<void>;
  getSession(token: string): Promise<RelaySession | null>;
  deleteSession(token: string): Promise<void>;
}

/** Decline: the item and its bytes leave the relay entirely, no residue. */
export async function declineAndDelete(store: RelayStore, id: string): Promise<void> {
  await store.deleteBlob(id);
  await store.deleteItem(id);
}

export class MemoryRelayStore implements RelayStore {
  private items = new Map<string, RelayItem>();
  private blobs = new Map<string, RelayBlob>();
  private sessions = new Map<string, RelaySession>();

  async putItem(item: RelayItem): Promise<void> {
    this.items.set(item.id, item);
  }
  async getItem(id: string): Promise<RelayItem | null> {
    return this.items.get(id) ?? null;
  }
  async listItems(): Promise<RelayItem[]> {
    return [...this.items.values()];
  }
  async deleteItem(id: string): Promise<void> {
    this.items.delete(id);
  }

  async putBlob(id: string, blob: RelayBlob): Promise<void> {
    this.blobs.set(id, blob);
  }
  async getBlob(id: string): Promise<RelayBlob | null> {
    return this.blobs.get(id) ?? null;
  }
  async deleteBlob(id: string): Promise<void> {
    this.blobs.delete(id);
  }

  async putSession(session: RelaySession): Promise<void> {
    this.sessions.set(session.token, session);
  }
  async getSession(token: string): Promise<RelaySession | null> {
    return this.sessions.get(token) ?? null;
  }
  async deleteSession(token: string): Promise<void> {
    this.sessions.delete(token);
  }
}
