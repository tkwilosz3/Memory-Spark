import { makeSession, passcodeMatches, SESSION_COOKIE, SESSION_TTL_MS } from "@/lib/relay/auth";
import {
  caregiverPasscode,
  familyPasscode,
  familyRoster,
  relayStore,
  requireSession,
} from "@/lib/relay/server";

// Passcode in → httpOnly session cookie out. The cookie is the key to the
// whole relay: contribution, queue, approval, sync, and media bytes all
// require it. Wrong passcode tells the caller nothing else.

export async function POST(req: Request): Promise<Response> {
  let passcode = "";
  try {
    ({ passcode = "" } = (await req.json()) as { passcode?: string });
  } catch {
    /* fall through to rejection */
  }
  // The caregiver passcode (when configured) opens an approval-capable
  // session; the family passcode opens a contribution session.
  const isCaregiver = !!caregiverPasscode() && passcodeMatches(passcode, caregiverPasscode());
  if (!isCaregiver && !passcodeMatches(passcode, familyPasscode())) {
    return Response.json({ error: "wrong passcode" }, { status: 401 });
  }
  const session = makeSession(
    crypto.randomUUID(),
    new Date().toISOString(),
    isCaregiver ? "caregiver" : "family"
  );
  await relayStore().putSession(session);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return new Response(JSON.stringify({ ok: true, roster: familyRoster() }), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "set-cookie": `${SESSION_COOKIE}=${encodeURIComponent(session.token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secure}`,
    },
  });
}

export async function GET(req: Request): Promise<Response> {
  const authed = await requireSession(req);
  return Response.json({ authed, roster: authed ? familyRoster() : [] });
}
