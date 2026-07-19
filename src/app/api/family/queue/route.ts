import { pendingItems } from "@/lib/relay/approval";
import { relayStore, requireSession, unauthorized } from "@/lib/relay/server";

/** The caregiver's approval queue: pending items, oldest first. */
export async function GET(req: Request): Promise<Response> {
  if (!(await requireSession(req, { caregiver: true }))) return unauthorized();
  const items = pendingItems(await relayStore().listItems());
  return Response.json({ items });
}
