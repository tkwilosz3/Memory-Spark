import { put, del, get } from "@vercel/blob";
import { Redis } from "@upstash/redis";
import { RelayBlob, RelayStore } from "./store";
import { RelayItem, RelaySession } from "./types";

// Production RelayStore: Upstash Redis for metadata/sessions, Vercel Blob
// (access: "private") for media bytes. Private blobs have no public URL —
// bytes leave only through our passcode-gated media route.

const ITEM = (id: string) => `relay:item:${id}`;
const ITEM_IDS = "relay:item-ids";
const SESSION = (token: string) => `relay:session:${token}`;
const BLOB_PATH = (id: string) => `relay/${id}`;

export class VendorRelayStore implements RelayStore {
  private redis: Redis;
  constructor() {
    this.redis = Redis.fromEnv();
  }

  async putItem(item: RelayItem): Promise<void> {
    await this.redis.set(ITEM(item.id), item);
    await this.redis.sadd(ITEM_IDS, item.id);
  }
  async getItem(id: string): Promise<RelayItem | null> {
    return (await this.redis.get<RelayItem>(ITEM(id))) ?? null;
  }
  async listItems(): Promise<RelayItem[]> {
    const ids = await this.redis.smembers(ITEM_IDS);
    if (ids.length === 0) return [];
    const items = await this.redis.mget<RelayItem[]>(...ids.map((id) => ITEM(String(id))));
    return items.filter((i): i is RelayItem => i !== null);
  }
  async deleteItem(id: string): Promise<void> {
    await this.redis.del(ITEM(id));
    await this.redis.srem(ITEM_IDS, id);
  }

  async putBlob(id: string, blob: RelayBlob): Promise<void> {
    await put(BLOB_PATH(id), Buffer.from(blob.bytes), {
      access: "private",
      contentType: blob.mimeType,
      addRandomSuffix: false,
    });
  }
  async getBlob(id: string): Promise<RelayBlob | null> {
    try {
      const result = await get(BLOB_PATH(id), { access: "private", useCache: false });
      if (!result || result.stream === null) return null;
      const bytes = new Uint8Array(await new Response(result.stream).arrayBuffer());
      return { bytes, mimeType: result.blob.contentType ?? "application/octet-stream" };
    } catch {
      return null;
    }
  }
  async deleteBlob(id: string): Promise<void> {
    try {
      await del(BLOB_PATH(id));
    } catch {
      // best-effort: a missing blob must never block a decline
    }
  }

  async putSession(session: RelaySession): Promise<void> {
    await this.redis.set(SESSION(session.token), session, {
      pxat: new Date(session.expiresAt).getTime(),
    });
  }
  async getSession(token: string): Promise<RelaySession | null> {
    return (await this.redis.get<RelaySession>(SESSION(token))) ?? null;
  }
  async deleteSession(token: string): Promise<void> {
    await this.redis.del(SESSION(token));
  }
}
