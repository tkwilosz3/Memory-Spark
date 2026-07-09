import { MediaItem } from "./types";

const P = (n: number, personName: string, relation: string, era: string): MediaItem => ({
  id: `sample-${n}`,
  kind: "photo",
  blobRef: `/sample-family/${n}.svg`,
  isSample: true,
  personName,
  relation,
  era,
  uploadedAt: "2026-01-01T00:00:00Z",
});

export const SAMPLE_FAMILY: MediaItem[] = [
  P(1, "Rose", "Wife", "1960s"),
  P(2, "Joe", "Brother", "1970s"),
  P(3, "Anna", "Daughter", "1980s"),
  P(4, "Michael", "Son", "1980s"),
  P(5, "Lily", "Granddaughter", "2010s"),
  P(6, "Sam", "Grandson", "2010s"),
];
