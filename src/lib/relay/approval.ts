import { RelayItem, RelayKind, VoicePurpose } from "./types";

// The approval state machine, as pure functions: pending → approved, or
// pending → gone (decline deletes; there is no "declined" state to leak).
// Contributors only ever learn "received" — never what happened after.

export interface SubmitInput {
  id: string;
  kind: RelayKind;
  contributorName: string;
  mimeType: string;
  createdAt: string;
  attachedTo?: string;
  personName?: string;
}

export function submitItem(input: SubmitInput): RelayItem {
  return { ...input, status: "pending" };
}

export interface ApprovalInput {
  approvedAt: string;
  packTheme?: string;
  voicePurpose?: VoicePurpose;
  sensitive?: boolean;
}

/** Approve a pending item. Approving anything else is a caller bug. */
export function approveItem(item: RelayItem, input: ApprovalInput): RelayItem {
  if (item.status !== "pending") {
    throw new Error(`cannot approve item in status "${item.status}"`);
  }
  const purpose =
    item.kind === "voice" ? (input.voicePurpose ?? "praise") : undefined;
  return {
    ...item,
    status: "approved",
    approvedAt: input.approvedAt,
    // Runtime guard: route bodies are untyped JSON; a non-string here must
    // not become a 500.
    packTheme:
      typeof input.packTheme === "string" ? input.packTheme.trim() || undefined : undefined,
    voicePurpose: purpose,
    sensitive: input.sensitive,
  };
}

/** Approved items her device hasn't pulled yet, oldest first. */
export function syncEligible(items: RelayItem[]): RelayItem[] {
  return items
    .filter((i) => i.status === "approved" && !i.syncedAt)
    .sort((a, b) => (a.approvedAt ?? "").localeCompare(b.approvedAt ?? ""));
}

export function markSynced(item: RelayItem, at: string): RelayItem {
  return { ...item, syncedAt: at };
}

export function pendingItems(items: RelayItem[]): RelayItem[] {
  return items
    .filter((i) => i.status === "pending")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
