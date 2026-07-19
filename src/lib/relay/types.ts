// The private relay: family contributions wait here, in a locked mailbox,
// until the caregiver approves them. Her device never trusts unapproved
// content — approval is the only door in.

export type RelayKind = "photo" | "video" | "voice";
export type VoicePurpose = "praise" | "intro" | "voice-game";
export type RelayStatus = "pending" | "approved";

export interface RelayItem {
  id: string;
  kind: RelayKind;
  contributorName: string;
  mimeType: string;
  createdAt: string; // ISO
  /** For voice notes recorded about a specific photo in the same send. */
  attachedTo?: string;
  /** Who the media shows (photos/videos), from the contributor's picker. */
  personName?: string;
  status: RelayStatus;
  approvedAt?: string;
  /** Caregiver-assigned at approval; Workstream C builds packs from it. */
  packTheme?: string;
  /** Caregiver-assigned purpose for approved voice notes. */
  voicePurpose?: VoicePurpose;
  sensitive?: boolean;
  /** Set once her device has pulled the item down. */
  syncedAt?: string;
}

export type RelayRole = "family" | "caregiver";

export interface RelaySession {
  token: string;
  expiresAt: string; // ISO
  /** Which passcode opened this session. Older sessions default to family. */
  role?: RelayRole;
}
