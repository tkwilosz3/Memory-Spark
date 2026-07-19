"use client";
import { useEffect, useRef, useState } from "react";
import {
  AppState,
  loadState,
  addMedia,
  addPack,
  deleteMoment,
  setStoryConsent,
} from "@/lib/store/local";
import { putBlob, getBlobUrl, deleteBlob } from "@/lib/store/media";
import { generatePack } from "@/lib/packgen";
import { SAMPLE_FAMILY } from "@/lib/sample-family";
import { TOT_PAIRS } from "@/lib/banks";
import { MediaItem, Moment } from "@/lib/types";
import { kindForFile, canonicalName } from "@/lib/upload";
import MemoryTree from "@/components/MemoryTree";
import FamilyMailbox from "@/components/FamilyMailbox";

function friendlyDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function MomentCard({
  moment,
  media,
  onDelete,
}: {
  moment: Moment;
  media: MediaItem | undefined;
  onDelete: (m: Moment) => void;
}) {
  const [photoUrl, setPhotoUrl] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  useEffect(() => {
    let live = true;
    if (media) getBlobUrl(media.blobRef).then((u) => live && setPhotoUrl(u));
    getBlobUrl(moment.audioRef).then((u) => live && setAudioUrl(u));
    return () => {
      live = false;
    };
  }, [moment.audioRef, media]);

  return (
    <li className="flex flex-col sm:flex-row gap-4 border border-stone-200 rounded-xl p-4">
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoUrl}
          alt={media?.personName ?? "Family memory"}
          className="w-24 h-24 rounded-lg object-contain bg-stone-100 flex-shrink-0"
        />
      ) : (
        <div className="w-24 h-24 rounded-lg bg-stone-100 flex items-center justify-center text-3xl flex-shrink-0">
          📷
        </div>
      )}
      <div className="flex-1 min-w-0 space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-medium text-stone-900">{moment.promptText}</p>
            <p className="text-sm text-stone-600">{friendlyDate(moment.createdAt)}</p>
          </div>
          <button
            onClick={() => onDelete(moment)}
            title="Delete this story"
            aria-label="Delete this story"
            className="text-stone-400 hover:text-red-700 text-lg transition-colors flex-shrink-0"
          >
            🗑
          </button>
        </div>
        {audioUrl && <audio controls src={audioUrl} className="w-full" preload="metadata" />}
      </div>
    </li>
  );
}

export default function Care() {
  const [state, setState] = useState<AppState | null>(null);
  const [form, setForm] = useState({ personName: "", relation: "", era: "" });
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [packCreated, setPackCreated] = useState(false);
  const packTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(packTimer.current), []);

  /** Only photos, songs, and short videos may reach her — anything else is
   *  kindly rejected here so a mis-dragged file can never become a game tile. */
  function takeFile(file: File | null) {
    if (!file) return;
    if (kindForFile(file.type) === null) {
      setPendingFile(null);
      setUploadError(
        `That file type isn't supported. Photos, songs, and short videos work best.`
      );
      return;
    }
    setUploadError("");
    setPendingFile(file);
  }

  useEffect(() => {
    setState(loadState());
  }, []);
  if (!state) return null;

  const weekAgo = Date.now() - 7 * 86400e3;
  const sessionsThisWeek = state.sessions.filter(
    (s) => new Date(s.startedAt).getTime() > weekAgo
  );
  // Soft pattern, never a streak: distinct play-days within the last 7 days.
  const daysThisWeek = state.progress.sparkDates.filter(
    (d) => new Date(`${d}T12:00:00`).getTime() > weekAgo
  ).length;

  // Most-recognized memories: correct-first-try games counted per target person.
  const recognized = new Map<string, number>();
  for (const s of state.sessions)
    for (const g of s.games)
      if (g.correctFirstTry && g.targetPerson)
        recognized.set(g.targetPerson, (recognized.get(g.targetPerson) ?? 0) + 1);
  const topRecognized = [...recognized.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);

  const allMedia = [...SAMPLE_FAMILY, ...state.media];
  const moments = [...state.moments].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  // Preference insights: count taps per chosen side, joined to TOT_PAIRS.
  const prefCounts = new Map<string, { a: number; b: number }>();
  for (const p of state.preferences) {
    const c = prefCounts.get(p.pairId) ?? { a: 0, b: 0 };
    c[p.choice]++;
    prefCounts.set(p.pairId, c);
  }
  const insights = [...prefCounts.entries()]
    .flatMap(([pairId, c]) => {
      const pair = TOT_PAIRS.find((t) => t.id === pairId);
      if (!pair) return []; // skip pairs that no longer resolve
      const total = c.a + c.b;
      const side = c.a >= c.b ? pair.a : pair.b;
      const count = Math.max(c.a, c.b);
      return [{ pairId, side, count, total }];
    })
    .sort((x, y) => y.count - x.count)
    .slice(0, 5);

  async function handleDeleteMoment(m: Moment) {
    if (!confirm("Delete this story? It will be gone from this device.")) return;
    setState(deleteMoment(m.id));
    await deleteBlob(m.audioRef); // best-effort
  }

  async function saveMedia() {
    if (!pendingFile || !form.personName) return;
    const kind = kindForFile(pendingFile.type);
    if (kind === null) return; // takeFile() already rejected; belt and braces
    const id = `m-${Date.now()}`;
    await putBlob(id, pendingFile);
    const item: MediaItem = {
      id,
      kind,
      blobRef: id,
      isSample: false,
      uploadedAt: new Date().toISOString(),
      ...form,
      // One person stays one person: "mom" resolves to an existing "Mom".
      personName: canonicalName(form.personName, allMedia.map((m) => m.personName)),
    };
    setState(addMedia(item));
    setPendingFile(null);
    setForm({ personName: "", relation: "", era: "" });
  }

  function createPack() {
    const all = [...SAMPLE_FAMILY, ...state!.media];
    setState(
      addPack(generatePack(all, `pack-${Date.now()}`, new Date().toISOString(), state!.voiceClips))
    );
    setPackCreated(true);
    clearTimeout(packTimer.current);
    packTimer.current = setTimeout(() => setPackCreated(false), 4000);
  }

  return (
    <main className="min-h-screen bg-stone-50">
      <div className="p-8 max-w-4xl mx-auto space-y-8">
        <header>
          <h1 className="text-3xl font-bold text-stone-900">Family Dashboard</h1>
          <p className="text-stone-600 mt-1">
            A window into her sessions — every moment here is one you gave her.
          </p>
        </header>

        <section className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
          <h2 className="text-xl font-semibold text-stone-900 mb-2">This week together</h2>
          <p className="text-lg text-stone-800">
            {sessionsThisWeek.length >= 3
              ? `🎉 ${sessionsThisWeek.length} memory sessions this week — you're giving her wonderful visits.`
              : `${sessionsThisWeek.length} memory session${
                  sessionsThisWeek.length === 1 ? "" : "s"
                } so far this week. Every one is a gift.`}
          </p>
          <p className="text-stone-700 mt-2">
            ⭐ {state.progress.starsTotal} stars earned all-time · played on {daysThisWeek}{" "}
            day{daysThisWeek === 1 ? "" : "s"} this week
          </p>
          {topRecognized.length > 0 && (
            <p className="text-emerald-800 mt-3 text-lg">
              💚 She lit up most for:{" "}
              {topRecognized.map(([name, count]) => `${name} (${count})`).join(", ")}
            </p>
          )}
        </section>

        <FamilyMailbox />

        {!state.settings.storyMomentsConsented ? (
          <section className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
            <h2 className="text-xl font-semibold text-stone-900 mb-2">Save her stories?</h2>
            <p className="text-stone-700">
              When she talks about a photo during play, MemorySpark can keep a short recording of
              her voice — a story told in her own words, saved for the family.
            </p>
            <ul className="text-stone-700 mt-3 space-y-1">
              <li>🎙️ Her voice is recorded only during play, when she&apos;s telling a story.</li>
              <li>🏠 Recordings stay only on this device — they never leave it.</li>
              <li>🗑 You can delete any story, anytime, with one tap.</li>
            </ul>
            <p className="text-stone-700 mt-3">
              Please tell her that her stories are being saved for the family — she may love
              knowing they&apos;ll be treasured.
            </p>
            <button
              onClick={() => setState(setStoryConsent(true))}
              className="mt-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg px-6 py-3 font-semibold transition-colors"
            >
              Yes, save our stories
            </button>
            {moments.length > 0 && (
              <div className="mt-6 border-t border-stone-100 pt-4 space-y-4">
                <p className="text-stone-700">
                  Recording is off — no new stories will be saved. Her stories from before are
                  still here, and you can listen to or delete any of them.
                </p>
                <ul className="space-y-4">
                  {moments.map((m) => (
                    <MomentCard
                      key={m.id}
                      moment={m}
                      media={allMedia.find((x) => x.id === m.mediaId)}
                      onDelete={handleDeleteMoment}
                    />
                  ))}
                </ul>
              </div>
            )}
          </section>
        ) : (
          <section className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6 space-y-4">
            <div>
              <h2 className="text-xl font-semibold text-stone-900">Memory Moments</h2>
              <p className="text-stone-600 mt-1">Her stories, in her voice.</p>
            </div>
            {moments.length === 0 ? (
              <p className="text-stone-700">
                After her next session, her stories will appear here.
              </p>
            ) : (
              <ul className="space-y-4">
                {moments.map((m) => (
                  <MomentCard
                    key={m.id}
                    moment={m}
                    media={allMedia.find((x) => x.id === m.mediaId)}
                    onDelete={handleDeleteMoment}
                  />
                ))}
              </ul>
            )}
            <div className="flex items-center justify-between border-t border-stone-100 pt-3">
              <span className="text-sm text-stone-600">Story saving is on</span>
              <button
                onClick={() => setState(setStoryConsent(false))}
                className="text-sm text-stone-500 hover:text-stone-800 underline transition-colors"
              >
                Turn off
              </button>
            </div>
          </section>
        )}

        {state.preferences.length >= 3 && insights.length > 0 && (
          <section className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
            <h2 className="text-xl font-semibold text-stone-900 mb-2">Little things she loves</h2>
            <ul className="text-stone-800 space-y-2 text-lg">
              {insights.map((i) => (
                <li key={i.pairId}>
                  {i.side.emoji} She picks {i.side.label.toLowerCase()}{" "}
                  {i.count === i.total ? "every time" : "most of the time"} ({i.count} of {i.total})
                </li>
              ))}
            </ul>
            <p className="text-stone-600 mt-3">
              💡 Small joys like these can make a visit sparkle — maybe bring one along next time.
            </p>
          </section>
        )}

        <section className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6 flex flex-col sm:flex-row items-center gap-6">
          <MemoryTree milestones={state.progress.treeMilestones} />
          <div>
            <h2 className="text-xl font-semibold text-stone-900">The Memory Tree</h2>
            <p className="text-stone-700 mt-1">
              It grows a new leaf with every session — and it never loses a leaf. On a quiet week
              it simply waits, as full as she left it.
            </p>
          </div>
        </section>

        <section className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6 space-y-4">
          <h2 className="text-xl font-semibold text-stone-900">Add a memory</h2>
          <div
            className="border-4 border-dashed border-stone-300 rounded-xl p-8 text-center text-stone-600"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              takeFile(e.dataTransfer.files[0] ?? null);
            }}
          >
            {pendingFile ? `Ready: ${pendingFile.name}` : "Drag a photo, song, or short video here, or "}
            {!pendingFile && (
              <label className="underline cursor-pointer text-emerald-800">
                choose a file
                <input
                  type="file"
                  accept="image/*,audio/*,video/*"
                  className="hidden"
                  onChange={(e) => takeFile(e.target.files?.[0] ?? null)}
                />
              </label>
            )}
          </div>
          {uploadError && <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">{uploadError}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(["personName", "relation", "era"] as const).map((f) => (
              <input
                key={f}
                value={form[f]}
                list={f === "personName" ? "existing-people" : undefined}
                placeholder={
                  f === "personName"
                    ? "Who is this?"
                    : f === "relation"
                      ? "Relation (e.g. Daughter)"
                      : "Era (e.g. 1970s)"
                }
                className="border border-stone-300 rounded-lg p-3 bg-white text-stone-900"
                onChange={(e) => setForm({ ...form, [f]: e.target.value })}
              />
            ))}
          </div>
          <datalist id="existing-people">
            {[...new Set(allMedia.map((m) => m.personName))].map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={saveMedia}
              disabled={!pendingFile || !form.personName}
              className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg px-6 py-3 font-semibold disabled:opacity-40 transition-colors"
            >
              Save memory
            </button>
            <button
              onClick={createPack}
              className="bg-stone-800 hover:bg-stone-900 text-white rounded-lg px-6 py-3 font-semibold transition-colors"
            >
              Create new game pack
            </button>
            {packCreated && (
              <span className="text-emerald-800 font-medium">
                ✓ New pack ready — it will be waiting for her next visit.
              </span>
            )}
          </div>
          <p className="text-stone-600">
            💡 Would you like to add a photo from a favorite trip? New memories make richer games.
          </p>
        </section>

        <section className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
          <h2 className="text-xl font-semibold text-stone-900 mb-2">Memories in the game</h2>
          <ul className="text-stone-800 space-y-1">
            {[...SAMPLE_FAMILY, ...state.media].map((m) => (
              <li key={m.id}>
                {m.kind === "audio" ? "🎵" : m.kind === "video" ? "🎬" : "📷"} {m.personName} — {m.relation}
                {m.isSample ? " (sample)" : ""}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
