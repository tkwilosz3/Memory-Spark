import { approveItem } from "@/lib/relay/approval";
import { VoicePurpose } from "@/lib/relay/types";
import { relayStore, requireSession, unauthorized } from "@/lib/relay/server";

interface ApproveBody {
  id?: string;
  packTheme?: string;
  voicePurpose?: VoicePurpose;
  sensitive?: boolean;
}

export async function POST(req: Request): Promise<Response> {
  if (!(await requireSession(req, { caregiver: true }))) return unauthorized();
  let body: ApproveBody = {};
  try {
    body = (await req.json()) as ApproveBody;
  } catch {
    /* rejected below */
  }
  if (!body.id) return Response.json({ error: "missing id" }, { status: 400 });
  const store = relayStore();
  const item = await store.getItem(body.id);
  if (!item) return Response.json({ error: "not found" }, { status: 404 });
  if (item.status !== "pending") {
    return Response.json({ error: "already approved" }, { status: 409 });
  }
  const approved = approveItem(item, {
    approvedAt: new Date().toISOString(),
    packTheme: body.packTheme,
    voicePurpose: body.voicePurpose,
    sensitive: body.sensitive,
  });
  await store.putItem(approved);
  return Response.json({ item: approved });
}
