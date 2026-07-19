import { declineAndDelete } from "@/lib/relay/store";
import { relayStore, requireSession, unauthorized } from "@/lib/relay/server";

// Decline deletes — metadata and bytes both, immediately. There is no
// declined state anywhere for a contributor to ever discover.

export async function POST(req: Request): Promise<Response> {
  if (!(await requireSession(req, { caregiver: true }))) return unauthorized();
  let id = "";
  try {
    ({ id = "" } = (await req.json()) as { id?: string });
  } catch {
    /* rejected below */
  }
  if (!id) return Response.json({ error: "missing id" }, { status: 400 });
  await declineAndDelete(relayStore(), id);
  return Response.json({ ok: true });
}
