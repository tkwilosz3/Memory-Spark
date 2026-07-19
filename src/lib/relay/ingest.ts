import { MediaItem, VoiceClip } from "../types";
import { RelayItem } from "./types";

// Turning approved relay items into her device's records — pure, so seam 1
// owns it. Relay ids double as device ids and blob keys: one item, one name,
// everywhere.

export interface IngestPlan {
  media: MediaItem[];
  clips: VoiceClip[];
  /** Photo/video ids to celebrate with an arrival moment. */
  arrivals: string[];
}

export function ingestPlan(items: RelayItem[]): IngestPlan {
  const media: MediaItem[] = [];
  const clips: VoiceClip[] = [];
  for (const item of items) {
    if (item.kind === "voice") {
      clips.push({
        id: item.id,
        contributorName: item.contributorName,
        purpose: item.voicePurpose ?? "praise",
        mediaId: item.attachedTo,
        blobRef: item.id,
        createdAt: item.createdAt,
      });
    } else {
      media.push({
        id: item.id,
        kind: item.kind,
        blobRef: item.id,
        isSample: false,
        // A face needs a name for games; an unnamed send still credits its sender.
        personName: item.personName ?? item.contributorName,
        relation: "",
        era: "",
        uploadedAt: item.approvedAt ?? item.createdAt,
        source: "relay",
        contributorName: item.contributorName,
        packTheme: item.packTheme,
        sensitive: item.sensitive,
      });
    }
  }
  return { media, clips, arrivals: media.map((m) => m.id) };
}
