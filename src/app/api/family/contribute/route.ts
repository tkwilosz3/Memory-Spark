import { submitItem } from "@/lib/relay/approval";
import { RelayKind } from "@/lib/relay/types";
import { relayStore, requireSession, unauthorized } from "@/lib/relay/server";

// Contribution intake. Everything a family member sends waits here as
// "pending" — nothing reaches her device until the caregiver approves it.

const KIND_FOR_MIME: Array<[prefix: string, kind: RelayKind]> = [
  ["image/", "photo"],
  ["video/", "video"],
  ["audio/", "voice"],
];

// Server-side backstop; the page enforces the friendlier limits (30s video)
// client-side where duration is knowable.
const MAX_BYTES: Record<RelayKind, number> = {
  photo: 15e6,
  voice: 15e6,
  video: 80e6,
};

export async function POST(req: Request): Promise<Response> {
  if (!(await requireSession(req))) return unauthorized();

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "expected multipart form data" }, { status: 400 });
  }
  const file = form.get("file");
  const contributorName = String(form.get("contributorName") ?? "").trim();
  const personName = String(form.get("personName") ?? "").trim();
  const attachedTo = String(form.get("attachedTo") ?? "").trim();

  if (!(file instanceof File)) {
    return Response.json({ error: "missing file" }, { status: 400 });
  }
  if (!contributorName) {
    return Response.json({ error: "missing contributor name" }, { status: 400 });
  }
  const kind = KIND_FOR_MIME.find(([prefix]) => file.type.startsWith(prefix))?.[1];
  if (!kind) {
    return Response.json(
      { error: "unsupported file type — photos, short videos, and voice notes work best" },
      { status: 415 }
    );
  }
  if (file.size === 0 || file.size > MAX_BYTES[kind]) {
    return Response.json({ error: "file is empty or too large" }, { status: 413 });
  }

  const store = relayStore();
  const id = `r-${crypto.randomUUID()}`;
  if (attachedTo && !(await store.getItem(attachedTo))) {
    return Response.json({ error: "unknown attached item" }, { status: 400 });
  }
  await store.putBlob(id, {
    bytes: new Uint8Array(await file.arrayBuffer()),
    mimeType: file.type,
  });
  await store.putItem(
    submitItem({
      id,
      kind,
      contributorName,
      mimeType: file.type,
      createdAt: new Date().toISOString(),
      attachedTo: attachedTo || undefined,
      personName: personName || undefined,
    })
  );
  return Response.json({ id }, { status: 201 });
}
