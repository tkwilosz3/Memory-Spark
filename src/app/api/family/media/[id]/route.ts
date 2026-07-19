import { relayStore, requireSession, unauthorized } from "@/lib/relay/server";

// The ONLY door to relay media bytes. No public URLs exist (private blobs);
// every byte leaves through this session check. Pending items are visible
// here too — the caregiver must see what she's approving.

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  if (!(await requireSession(req, { caregiver: true }))) return unauthorized();
  const { id } = await params;
  const store = relayStore();
  const item = await store.getItem(id);
  if (!item) return Response.json({ error: "not found" }, { status: 404 });
  const blob = await store.getBlob(id);
  if (!blob) return Response.json({ error: "not found" }, { status: 404 });
  return new Response(Buffer.from(blob.bytes), {
    status: 200,
    headers: {
      "content-type": blob.mimeType,
      "cache-control": "private, no-store",
    },
  });
}
