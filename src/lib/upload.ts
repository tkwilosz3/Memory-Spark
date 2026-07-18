import { MediaKind } from "./types";

/**
 * Map an uploaded file's MIME type to a media kind. Anything outside the
 * allowlist is rejected (returns null) so a mis-dragged file can never reach
 * the patient as a broken tile.
 */
export function kindForFile(mimeType: string): MediaKind | null {
  if (mimeType.startsWith("image/")) return "photo";
  if (mimeType.startsWith("audio/")) return "audio";
  if (mimeType.startsWith("video/")) return "video";
  return null;
}

/**
 * Resolve a typed person name against existing people, case- and
 * whitespace-insensitively, so "mom" and "Mom " stay one person. Unmatched
 * names pass through trimmed (new person).
 */
export function canonicalName(input: string, existingNames: string[]): string {
  const trimmed = input.trim().replace(/\s+/g, " ");
  const match = existingNames.find(
    (n) => n.trim().replace(/\s+/g, " ").toLowerCase() === trimmed.toLowerCase()
  );
  return match ?? trimmed;
}
