import { openDB, IDBPDatabase } from "idb";

const DB = "memoryspark-media";
const STORE = "blobs";

let dbPromise: Promise<IDBPDatabase> | null = null;
function db(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB, 1, {
      upgrade(d) { d.createObjectStore(STORE); },
    });
  }
  return dbPromise;
}

export async function putBlob(id: string, blob: Blob): Promise<void> {
  await (await db()).put(STORE, blob, id);
}

export async function deleteBlob(id: string): Promise<void> {
  try {
    await (await db()).delete(STORE, id);
    const url = urlCache.get(id);
    if (url) {
      URL.revokeObjectURL(url);
      urlCache.delete(id);
    }
  } catch {
    // best-effort: a missing blob should never block deleting the moment
  }
}

const urlCache = new Map<string, string>();

export async function getBlobUrl(blobRef: string): Promise<string> {
  if (blobRef.startsWith("/")) return blobRef; // sample media in /public
  const cached = urlCache.get(blobRef);
  if (cached) return cached;
  const blob = (await (await db()).get(STORE, blobRef)) as Blob | undefined;
  if (!blob) return "";
  const url = URL.createObjectURL(blob);
  urlCache.set(blobRef, url);
  return url;
}
