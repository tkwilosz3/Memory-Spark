"use client";

// The arrival moment's presentation, shared verbatim between the patient
// session and the caregiver's "Preview as patient" — the preview IS the
// real thing, not a mockup.

export interface ArrivalMomentProps {
  kind: "photo" | "video" | "audio";
  url: string;
  contributorName?: string;
  personName: string;
}

export default function ArrivalMoment({ kind, url, contributorName, personName }: ArrivalMomentProps) {
  return (
    <div className="flex flex-col items-center gap-8 text-center">
      <p className="text-5xl font-bold text-stone-900 leading-snug">
        {contributorName
          ? `${contributorName} sent you something new 💌`
          : "Something new arrived for you 💌"}
      </p>
      <div className="rounded-3xl overflow-hidden shadow-xl bg-white">
        {kind === "video" ? (
          <video src={url} autoPlay muted playsInline loop className="h-[45vh] w-auto max-w-full object-contain" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={personName} className="h-[45vh] w-auto max-w-full object-contain" />
        )}
      </div>
    </div>
  );
}
