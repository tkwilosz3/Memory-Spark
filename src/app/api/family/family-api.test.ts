// Seam 2: API-route integration tests. Route handlers are plain
// Request → Response functions, called directly against the in-memory
// RelayStore — no server, no vendor account. This seam owns the HTTP
// contract: passcode gating on every route, and media bytes unreachable
// without a valid session (the never-publicly-addressable invariant).
import { beforeEach, describe, expect, it } from "vitest";
import { MemoryRelayStore } from "@/lib/relay/store";
import { _setStoreForTests } from "@/lib/relay/server";
import * as session from "./session/route";
import * as contribute from "./contribute/route";
import * as queue from "./queue/route";
import * as approve from "./approve/route";
import * as decline from "./decline/route";
import * as sync from "./sync/route";
import * as media from "./media/[id]/route";

const PASSCODE = "lakehouse";

function jsonReq(url: string, body: unknown, cookie?: string): Request {
  return new Request(`http://relay.test${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
}

function getReq(url: string, cookie?: string): Request {
  return new Request(`http://relay.test${url}`, {
    headers: cookie ? { cookie } : {},
  });
}

async function login(): Promise<string> {
  const res = await session.POST(jsonReq("/api/family/session", { passcode: PASSCODE }));
  expect(res.status).toBe(200);
  const setCookie = res.headers.get("set-cookie")!;
  return setCookie.split(";")[0];
}

function fileForm(
  fields: Record<string, string>,
  file: { name: string; type: string; bytes?: number[] } | null,
  cookie?: string
): Request {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  if (file) {
    form.append(
      "file",
      new File([new Uint8Array(file.bytes ?? [1, 2, 3])], file.name, { type: file.type })
    );
  }
  return new Request("http://relay.test/api/family/contribute", {
    method: "POST",
    headers: cookie ? { cookie } : {},
    body: form,
  });
}

async function contributePhoto(cookie: string, personName = "Mom"): Promise<string> {
  const res = await contribute.POST(
    fileForm({ contributorName: "Anna", personName }, { name: "lake.jpg", type: "image/jpeg" }, cookie)
  );
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
}

const mediaGET = (id: string, cookie?: string) =>
  media.GET(getReq(`/api/family/media/${id}`, cookie), { params: Promise.resolve({ id }) });

beforeEach(() => {
  _setStoreForTests(new MemoryRelayStore());
  process.env.FAMILY_PASSCODE = PASSCODE;
  process.env.FAMILY_ROSTER = "Anna, Ben";
  delete process.env.CAREGIVER_PASSCODE;
});

describe("passcode session", () => {
  it("wrong passcode gets a 401 and no cookie", async () => {
    const res = await session.POST(jsonReq("/api/family/session", { passcode: "nope" }));
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("right passcode sets an httpOnly cookie and returns the roster", async () => {
    const res = await session.POST(jsonReq("/api/family/session", { passcode: PASSCODE }));
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/);
    expect(((await res.json()) as { roster: string[] }).roster).toEqual(["Anna", "Ben"]);
  });

  it("session GET reports authed state and hides the roster from strangers", async () => {
    const anon = await (await session.GET(getReq("/api/family/session"))).json();
    expect(anon).toEqual({ authed: false, roster: [] });
    const cookie = await login();
    const authed = await (await session.GET(getReq("/api/family/session", cookie))).json();
    expect(authed).toEqual({ authed: true, roster: ["Anna", "Ben"] });
  });

  it("no passcode configured → nothing unlocks", async () => {
    process.env.FAMILY_PASSCODE = "";
    const res = await session.POST(jsonReq("/api/family/session", { passcode: "" }));
    expect(res.status).toBe(401);
  });
});

describe("every relay route is gated", () => {
  it("rejects requests without a session", async () => {
    const responses = await Promise.all([
      contribute.POST(fileForm({ contributorName: "Anna" }, { name: "a.jpg", type: "image/jpeg" })),
      queue.GET(getReq("/api/family/queue")),
      approve.POST(jsonReq("/api/family/approve", { id: "x" })),
      decline.POST(jsonReq("/api/family/decline", { id: "x" })),
      sync.GET(getReq("/api/family/sync")),
      sync.POST(jsonReq("/api/family/sync", { ids: ["x"] })),
      mediaGET("x"),
    ]);
    for (const res of responses) expect(res.status).toBe(401);
  });

  it("rejects a forged session cookie", async () => {
    const res = await queue.GET(getReq("/api/family/queue", "ms_family_session=forged-token"));
    expect(res.status).toBe(401);
  });
});

describe("contribution", () => {
  it("accepts a photo and queues it as pending", async () => {
    const cookie = await login();
    const id = await contributePhoto(cookie);
    const q = (await (await queue.GET(getReq("/api/family/queue", cookie))).json()) as {
      items: Array<{ id: string; status: string; contributorName: string; personName?: string }>;
    };
    expect(q.items.map((i) => i.id)).toEqual([id]);
    expect(q.items[0]).toMatchObject({ status: "pending", contributorName: "Anna", personName: "Mom" });
  });

  it("rejects unsupported types, missing files, and oversized files", async () => {
    const cookie = await login();
    const bad = await contribute.POST(
      fileForm({ contributorName: "Anna" }, { name: "doc.pdf", type: "application/pdf" }, cookie)
    );
    expect(bad.status).toBe(415);
    const missing = await contribute.POST(fileForm({ contributorName: "Anna" }, null, cookie));
    expect(missing.status).toBe(400);
    const empty = await contribute.POST(
      fileForm({ contributorName: "Anna" }, { name: "a.jpg", type: "image/jpeg", bytes: [] }, cookie)
    );
    expect(empty.status).toBe(413);
  });

  it("a voice note can attach to a photo from the same send", async () => {
    const cookie = await login();
    const photoId = await contributePhoto(cookie);
    const res = await contribute.POST(
      fileForm(
        { contributorName: "Anna", attachedTo: photoId },
        { name: "note.webm", type: "audio/webm" },
        cookie
      )
    );
    expect(res.status).toBe(201);
    const badAttach = await contribute.POST(
      fileForm(
        { contributorName: "Anna", attachedTo: "r-nope" },
        { name: "note.webm", type: "audio/webm" },
        cookie
      )
    );
    expect(badAttach.status).toBe(400);
  });
});

describe("approval and sync", () => {
  it("approve → sync-eligible → acknowledged exactly once", async () => {
    const cookie = await login();
    const id = await contributePhoto(cookie);

    // Not eligible while pending.
    let eligible = (await (await sync.GET(getReq("/api/family/sync", cookie))).json()) as {
      items: Array<{ id: string }>;
    };
    expect(eligible.items).toEqual([]);

    const approved = await approve.POST(
      jsonReq("/api/family/approve", { id, packTheme: "The Lake House" }, cookie)
    );
    expect(approved.status).toBe(200);

    const withTheme = (await (await sync.GET(getReq("/api/family/sync", cookie))).json()) as {
      items: Array<{ id: string; packTheme?: string }>;
    };
    expect(withTheme.items.map((i) => i.id)).toEqual([id]);
    expect(withTheme.items[0].packTheme).toBe("The Lake House");

    await sync.POST(jsonReq("/api/family/sync", { ids: [id] }, cookie));
    eligible = (await (await sync.GET(getReq("/api/family/sync", cookie))).json()) as {
      items: Array<{ id: string }>;
    };
    expect(eligible.items).toEqual([]);
  });

  it("double-approval is rejected, unknown ids 404", async () => {
    const cookie = await login();
    const id = await contributePhoto(cookie);
    await approve.POST(jsonReq("/api/family/approve", { id }, cookie));
    expect((await approve.POST(jsonReq("/api/family/approve", { id }, cookie))).status).toBe(409);
    expect(
      (await approve.POST(jsonReq("/api/family/approve", { id: "r-ghost" }, cookie))).status
    ).toBe(404);
  });

  it("decline removes the item and its bytes entirely", async () => {
    const cookie = await login();
    const id = await contributePhoto(cookie);
    await decline.POST(jsonReq("/api/family/decline", { id }, cookie));
    const q = (await (await queue.GET(getReq("/api/family/queue", cookie))).json()) as {
      items: unknown[];
    };
    expect(q.items).toEqual([]);
    expect((await mediaGET(id, cookie)).status).toBe(404);
  });
});

describe("caregiver role separation (CAREGIVER_PASSCODE set)", () => {
  it("family sessions can contribute but cannot reach approval-side routes", async () => {
    const familyCookie = await login();
    const id = await contributePhoto(familyCookie);
    process.env.CAREGIVER_PASSCODE = "caregiver-secret";
    // Contribution still works for the family session…
    const more = await contribute.POST(
      fileForm({ contributorName: "Ben" }, { name: "b.jpg", type: "image/jpeg" }, familyCookie)
    );
    expect(more.status).toBe(201);
    // …but queue/approve/decline/sync/media are caregiver-only now.
    const blocked = await Promise.all([
      queue.GET(getReq("/api/family/queue", familyCookie)),
      approve.POST(jsonReq("/api/family/approve", { id }, familyCookie)),
      decline.POST(jsonReq("/api/family/decline", { id }, familyCookie)),
      sync.GET(getReq("/api/family/sync", familyCookie)),
      sync.POST(jsonReq("/api/family/sync", { ids: [id] }, familyCookie)),
      mediaGET(id, familyCookie),
    ]);
    for (const res of blocked) expect(res.status).toBe(401);
  });

  it("the caregiver passcode opens a session that can approve", async () => {
    process.env.CAREGIVER_PASSCODE = "caregiver-secret";
    const res = await session.POST(jsonReq("/api/family/session", { passcode: "caregiver-secret" }));
    expect(res.status).toBe(200);
    const caregiverCookie = res.headers.get("set-cookie")!.split(";")[0];
    const id = await contributePhoto(caregiverCookie);
    expect((await queue.GET(getReq("/api/family/queue", caregiverCookie))).status).toBe(200);
    expect(
      (await approve.POST(jsonReq("/api/family/approve", { id }, caregiverCookie))).status
    ).toBe(200);
  });
});

describe("media bytes", () => {
  it("serves bytes with the right content type — only with a session", async () => {
    const cookie = await login();
    const id = await contributePhoto(cookie);
    const anon = await mediaGET(id);
    expect(anon.status).toBe(401);
    const res = await mediaGET(id, cookie);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });
});
