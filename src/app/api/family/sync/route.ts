import { markSynced, syncEligible } from "@/lib/relay/approval";
import { relayStore, requireSession, unauthorized } from "@/lib/relay/server";

// Her device's quiet mailbox check: GET lists approved-not-yet-synced items;
// POST acknowledges the ones it stored, so they are delivered exactly once.

export async function GET(req: Request): Promise<Response> {
  if (!(await requireSession(req, { caregiver: true }))) return unauthorized();
  const items = syncEligible(await relayStore().listItems());
  return Response.json({ items });
}

export async function POST(req: Request): Promise<Response> {
  if (!(await requireSession(req, { caregiver: true }))) return unauthorized();
  let ids: string[] = [];
  try {
    ({ ids = [] } = (await req.json()) as { ids?: string[] });
  } catch {
    /* rejected below */
  }
  if (!Array.isArray(ids) || ids.length === 0) {
    return Response.json({ error: "missing ids" }, { status: 400 });
  }
  const store = relayStore();
  const now = new Date().toISOString();
  // Parallel: sequential Redis roundtrips per id would scale poorly.
  await Promise.all(
    ids.map(async (id) => {
      if (typeof id !== "string") return;
      const item = await store.getItem(id);
      if (item && item.status === "approved" && !item.syncedAt) {
        await store.putItem(markSynced(item, now));
      }
    })
  );
  return Response.json({ ok: true });
}
