"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { RelayItem, VoicePurpose } from "@/lib/relay/types";
import ArrivalMoment from "./ArrivalMoment";

// The caregiver's approval queue. Everything the family sends waits here;
// approve → syncs to her device on next open; decline → deleted entirely,
// and the contributor never knows. Media previews come through the gated
// media route — the same door her device uses.

function PendingCard({
  item,
  onApproved,
  onDeclined,
}: {
  item: RelayItem;
  onApproved: (item: RelayItem) => void;
  onDeclined: (id: string) => void;
}) {
  const [packTheme, setPackTheme] = useState("");
  const [purpose, setPurpose] = useState<VoicePurpose>("praise");
  const [busy, setBusy] = useState(false);
  const mediaUrl = `/api/family/media/${item.id}`;
  // Approval/decline removes this card from the parent's list, unmounting it
  // before the finally block runs — guard the trailing setBusy.
  const mounted = useRef(true);
  useEffect(() => {
    return () => {
      mounted.current = false;
    };
  }, []);

  async function approve() {
    setBusy(true);
    try {
      const res = await fetch("/api/family/approve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          packTheme: packTheme || undefined,
          voicePurpose: item.kind === "voice" ? purpose : undefined,
        }),
      });
      if (res.ok) onApproved(((await res.json()) as { item: RelayItem }).item);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function decline() {
    if (!confirm("Remove this? It will be deleted — the sender won't be told.")) return;
    setBusy(true);
    try {
      const res = await fetch("/api/family/decline", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      if (res.ok) onDeclined(item.id);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <li className="border border-stone-200 rounded-xl p-4 space-y-3">
      <div className="flex items-center gap-3">
        <span className="text-2xl">{item.kind === "voice" ? "🎙️" : item.kind === "video" ? "🎬" : "📷"}</span>
        <div>
          <p className="font-medium text-stone-900">From {item.contributorName}</p>
          {item.personName && <p className="text-sm text-stone-600">Shows: {item.personName}</p>}
        </div>
      </div>
      {item.kind === "photo" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mediaUrl} alt={`From ${item.contributorName}`} className="max-h-56 rounded-lg object-contain bg-stone-100" />
      )}
      {item.kind === "video" && (
        <video src={mediaUrl} controls preload="metadata" className="max-h-56 rounded-lg w-full bg-stone-100" />
      )}
      {item.kind === "voice" && <audio src={mediaUrl} controls preload="metadata" className="w-full" />}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          value={packTheme}
          onChange={(e) => setPackTheme(e.target.value)}
          placeholder={'Theme (optional, e.g. "The Lake House")'}
          className="border border-stone-300 rounded-lg p-2 bg-white text-stone-900"
        />
        {item.kind === "voice" && (
          <select
            value={purpose}
            onChange={(e) => setPurpose(e.target.value as VoicePurpose)}
            className="border border-stone-300 rounded-lg p-2 bg-white text-stone-900"
            aria-label="How should her app use this voice note?"
          >
            <option value="praise">Play as personal praise</option>
            <option value="intro">Play as a photo intro</option>
            <option value="voice-game">Use in the &ldquo;Whose Voice?&rdquo; game</option>
          </select>
        )}
      </div>
      <div className="flex gap-3">
        <button
          onClick={() => void approve()}
          disabled={busy}
          className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg px-5 py-2 font-semibold disabled:opacity-40 transition-colors"
        >
          Approve
        </button>
        <button
          onClick={() => void decline()}
          disabled={busy}
          className="bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-lg px-5 py-2 font-semibold disabled:opacity-40 transition-colors"
        >
          Remove
        </button>
      </div>
    </li>
  );
}

export default function FamilyMailbox() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState("");
  const [items, setItems] = useState<RelayItem[]>([]);
  const [justApproved, setJustApproved] = useState<RelayItem | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const liveRef = useRef(true);
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/family/queue");
      if (!liveRef.current) return;
      if (!res.ok) return setAuthed(false);
      const data = (await res.json()) as { items: RelayItem[] };
      if (!liveRef.current) return;
      setAuthed(true);
      setItems(data.items);
    } catch {
      if (liveRef.current) setAuthed(false);
    }
  }, []);

  useEffect(() => {
    liveRef.current = true;
    void refresh();
    return () => {
      liveRef.current = false;
    };
  }, [refresh]);

  async function connect() {
    setError("");
    const res = await fetch("/api/family/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ passcode }),
    });
    if (!res.ok) {
      setError("That passcode didn't match.");
      return;
    }
    setPasscode("");
    await refresh();
  }

  if (authed === null) return null;

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6 space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-stone-900">Family mailbox</h2>
        <p className="text-stone-600 mt-1">
          Photos, videos, and voice notes the family sends — you approve each one before it
          reaches her.
        </p>
      </div>

      {!authed ? (
        <div className="space-y-3">
          <p className="text-stone-700">
            Connect with the family passcode to open the mailbox on this device.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && passcode && void connect()}
              placeholder="Family passcode"
              className="border border-stone-300 rounded-lg p-3 bg-white text-stone-900 flex-1"
            />
            <button
              onClick={() => void connect()}
              disabled={!passcode}
              className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg px-6 py-3 font-semibold disabled:opacity-40 transition-colors"
            >
              Connect
            </button>
          </div>
          {error && <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">{error}</p>}
        </div>
      ) : (
        <>
          {justApproved && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 space-y-2">
              <p className="text-emerald-900 font-medium">
                ✓ Approved — it will appear in tomorrow&apos;s session.
              </p>
              {justApproved.kind !== "voice" && (
                <button
                  onClick={() => setPreviewing(true)}
                  className="text-emerald-800 underline font-medium"
                >
                  Preview as patient
                </button>
              )}
            </div>
          )}
          {previewing && justApproved && (
            <div
              className="fixed inset-0 bg-amber-50 z-50 flex flex-col items-center justify-center gap-8 p-8"
              role="dialog"
              aria-label="Preview as patient"
            >
              <ArrivalMoment
                kind={justApproved.kind === "video" ? "video" : "photo"}
                url={`/api/family/media/${justApproved.id}`}
                contributorName={justApproved.contributorName}
                personName={justApproved.personName ?? justApproved.contributorName}
              />
              <button
                onClick={() => setPreviewing(false)}
                className="rounded-2xl bg-stone-800 hover:bg-stone-900 text-white text-xl font-semibold px-8 py-4 transition-colors"
              >
                Close preview
              </button>
            </div>
          )}
          {items.length === 0 ? (
            <p className="text-stone-700">
              Nothing waiting right now. Share the family link — anything they send will appear
              here first.
            </p>
          ) : (
            <ul className="space-y-4">
              {items.map((item) => (
                <PendingCard
                  key={item.id}
                  item={item}
                  onApproved={(approved) => {
                    setItems((prev) => prev.filter((i) => i.id !== approved.id));
                    setJustApproved(approved);
                    setPreviewing(false);
                  }}
                  onDeclined={(id) => setItems((prev) => prev.filter((i) => i.id !== id))}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
