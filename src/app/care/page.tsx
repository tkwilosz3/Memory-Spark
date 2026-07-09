"use client";
import { useEffect, useState } from "react";
import { AppState, loadState, addMedia, addPack } from "@/lib/store/local";
import { putBlob } from "@/lib/store/media";
import { generatePack } from "@/lib/packgen";
import { SAMPLE_FAMILY } from "@/lib/sample-family";
import { MediaItem } from "@/lib/types";
import MemoryTree from "@/components/MemoryTree";

export default function Care() {
  const [state, setState] = useState<AppState | null>(null);
  const [form, setForm] = useState({ personName: "", relation: "", era: "" });
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [packCreated, setPackCreated] = useState(false);

  useEffect(() => {
    setState(loadState());
  }, []);
  if (!state) return null;

  const weekAgo = Date.now() - 7 * 86400e3;
  const sessionsThisWeek = state.sessions.filter(
    (s) => new Date(s.startedAt).getTime() > weekAgo
  );

  // Most-recognized memories: correct-first-try games counted per target person.
  const recognized = new Map<string, number>();
  for (const s of state.sessions)
    for (const g of s.games)
      if (g.correctFirstTry && g.targetPerson)
        recognized.set(g.targetPerson, (recognized.get(g.targetPerson) ?? 0) + 1);
  const topRecognized = [...recognized.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);

  async function saveMedia() {
    if (!pendingFile || !form.personName) return;
    const id = `m-${Date.now()}`;
    await putBlob(id, pendingFile);
    const item: MediaItem = {
      id,
      kind: pendingFile.type.startsWith("audio") ? "audio" : "photo",
      blobRef: id,
      isSample: false,
      uploadedAt: new Date().toISOString(),
      ...form,
    };
    setState(addMedia(item));
    setPendingFile(null);
    setForm({ personName: "", relation: "", era: "" });
  }

  function createPack() {
    const all = [...SAMPLE_FAMILY, ...state!.media];
    setState(addPack(generatePack(all, `pack-${Date.now()}`, new Date().toISOString())));
    setPackCreated(true);
    setTimeout(() => setPackCreated(false), 4000);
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
            ⭐ {state.progress.starsTotal} stars earned all-time · 🔥{" "}
            {state.progress.sparkDates.length} day{state.progress.sparkDates.length === 1 ? "" : "s"}{" "}
            played
          </p>
          {topRecognized.length > 0 && (
            <p className="text-emerald-800 mt-3 text-lg">
              💚 She lit up most for:{" "}
              {topRecognized.map(([name, count]) => `${name} (${count})`).join(", ")}
            </p>
          )}
        </section>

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
              setPendingFile(e.dataTransfer.files[0] ?? null);
            }}
          >
            {pendingFile ? `Ready: ${pendingFile.name}` : "Drag a photo or song here, or "}
            {!pendingFile && (
              <label className="underline cursor-pointer text-emerald-800">
                choose a file
                <input
                  type="file"
                  accept="image/*,audio/*"
                  className="hidden"
                  onChange={(e) => setPendingFile(e.target.files?.[0] ?? null)}
                />
              </label>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(["personName", "relation", "era"] as const).map((f) => (
              <input
                key={f}
                value={form[f]}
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
                {m.kind === "audio" ? "🎵" : "📷"} {m.personName} — {m.relation}
                {m.isSample ? " (sample)" : ""}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
