import { stageLabel, type Stage } from "@/lib/contacts";

export const WON_REASONS = [
  { value: "price_fit", label: "Price fit" },
  { value: "timing", label: "Timing" },
  { value: "referral", label: "Referral / trust" },
  { value: "other", label: "Other" },
] as const;

export const LOST_REASONS = [
  { value: "price", label: "Price" },
  { value: "timing", label: "Timing" },
  { value: "chose_other", label: "Chose someone else" },
  { value: "no_response", label: "No response" },
  { value: "not_a_fit", label: "Not a fit" },
  { value: "other", label: "Other" },
] as const;

export type WonReason = (typeof WON_REASONS)[number]["value"];
export type LostReason = (typeof LOST_REASONS)[number]["value"];

export type ContactEvent = {
  id: string;
  actor_id: string | null;
  kind: string;
  source: string;
  stage: string | null;
  assignee_id: string | null;
  tag: string | null;
  reason: string | null;
  reason_note: string | null;
  created_at: string;
};

const NO_REASON = "No reason given";

export function reasonsFor(stage: "won" | "lost") {
  return stage === "won" ? WON_REASONS : LOST_REASONS;
}

export function reasonValue(stage: Stage, raw: string): string | null | undefined {
  const text = raw.trim();
  if (!text || text.toLowerCase() === NO_REASON.toLowerCase()) return null;
  if (stage !== "won" && stage !== "lost") return null;
  const list = reasonsFor(stage);
  const match = list.find(
    (reason) => reason.value === text || reason.label.toLowerCase() === text.toLowerCase(),
  );
  return match ? match.value : undefined;
}

export function reasonLabel(stage: string | null, reason: string | null): string {
  if (stage !== "won" && stage !== "lost") return "";
  if (!reason) return NO_REASON;
  const list = reasonsFor(stage);
  return list.find((item) => item.value === reason)?.label ?? NO_REASON;
}

export function historySentence(
  event: ContactEvent,
  who: string,
  assigneeEmail: string | null,
  when = formatWhen(event.created_at),
): string {
  const action = actionOf(event, assigneeEmail);
  const how =
    event.source === "ai"
      ? "suggested by AI"
      : event.source === "import"
        ? importHow(event.tag)
        : event.source === "hand"
          ? "by hand"
          : event.source === "document"
            ? null
            : null;
  const reason = event.kind === "stage" || event.kind === "imported" ? outcomeOf(event) : null;
  return [event.source === "whatsapp" ? action : `${who} ${action}`, how, reason, when].filter(Boolean).join(" · ");
}

function actionOf(event: ContactEvent, assigneeEmail: string | null): string {
  if (event.kind === "created") return event.source === "whatsapp" ? "WhatsApp added this contact" : "added this contact";
  if (event.kind === "imported") {
    return event.stage && event.stage !== "new" ? `imported this contact as ${stageLabel(event.stage)}` : "imported this contact";
  }
  if (event.kind === "stage") return `moved this to ${stageLabel(event.stage ?? "")}`;
  if (event.kind === "owner") {
    return assigneeEmail ? `assigned this to ${assigneeEmail}` : "left this unassigned";
  }
  if (event.kind === "tag_added") return `added the tag ${event.tag ?? ""}`.trim();
  if (event.kind === "tag_removed") return `removed the tag ${event.tag ?? ""}`.trim();
  if (event.kind === "detail") return `saved ${event.tag || "a detail"} from document: ${event.reason_note || "a file"}`;
  return "updated this contact";
}

function importHow(tag: string | null): string {
  if (tag === "import-register") return "from a photo of a register";
  if (tag === "import-cards") return "from visiting cards";
  if (tag === "import-whatsapp") return "from a WhatsApp chat";
  return "from a spreadsheet";
}

function outcomeOf(event: ContactEvent): string | null {
  if (event.stage !== "won" && event.stage !== "lost") return null;
  const reason = reasonLabel(event.stage, event.reason);
  const note = event.reason_note?.trim();
  return note ? `${reason} · ${note}` : reason;
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
