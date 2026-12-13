import type { DayItem } from "@/app/inbox/ai-actions";

const KEY = "mini-crm-guide";

export type GuideReason = "sent" | "skipped" | "saved";

export type GuideChange = {
  leftId: string;
  reason: GuideReason;
  next: DayItem | null;
};

type Stored = { items: DayItem[]; empty?: boolean };

let lastChange: GuideChange | null = null;

function isItem(value: unknown): value is DayItem {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  if (typeof row.contact_id !== "string" || typeof row.name !== "string" || typeof row.why !== "string") return false;
  if (row.action !== "reply" && row.action !== "remind" && row.action !== "assign") return false;
  if (row.action === "remind" && (typeof row.due_at !== "string" || typeof row.note !== "string")) return false;
  return true;
}

export function readGuide(): Stored | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { items?: unknown; empty?: unknown };
    if (!Array.isArray(parsed.items)) return null;
    return { items: parsed.items.filter(isItem), empty: parsed.empty === true };
  } catch {
    return null;
  }
}

export function readLastChange(): GuideChange | null {
  return lastChange;
}

function publish() {
  window.dispatchEvent(new Event("mini-crm-guide"));
}

export function writeGuide(items: DayItem[], empty = false) {
  lastChange = null;
  sessionStorage.setItem(KEY, JSON.stringify({ items, empty }));
  publish();
}

export function advanceGuide(contactId: string, reason: GuideReason): DayItem | null {
  const stored = readGuide();
  const items = stored?.items ?? [];
  const current = items[0];
  if (!current || current.contact_id !== contactId) return current ?? null;
  if (reason === "sent" && current.action !== "reply") return current;
  const nextItems = items.slice(1);
  const next = nextItems[0] ?? null;
  lastChange = { leftId: contactId, reason, next };
  sessionStorage.setItem(KEY, JSON.stringify({ items: nextItems, empty: false }));
  publish();
  return next;
}

export function whenLabel(dueAt: string): string {
  return new Date(dueAt).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function stepSentence(item: DayItem): string {
  if (item.action === "remind" && item.due_at) {
    const note = item.note ? `: ${item.note}` : "";
    return `Save a reminder for ${whenLabel(item.due_at)}${note}.`;
  }
  if (item.action === "assign") return "This lead has no owner. Take it.";
  return "Open the chat and answer them.";
}

export function nextSentence(item: DayItem): string {
  if (item.action === "assign") return `Next is ${item.name}. Take the lead from the list.`;
  if (item.action === "remind") return `Next is ${item.name}. Save their reminder from the list.`;
  return `Next is ${item.name}. Open the chat and answer them.`;
}

export function doneSentence(reason: GuideReason, next: DayItem | null): string {
  const lead = reason === "sent" ? "Sent." : reason === "saved" ? "Saved." : "Skipped.";
  return next ? `${lead} ${nextSentence(next)}` : `${lead} That's the list.`;
}
