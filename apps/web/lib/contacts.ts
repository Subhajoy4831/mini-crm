export const STAGES = [
  { value: "new", label: "New" },
  { value: "in_talks", label: "In Talks" },
  { value: "won", label: "Won" },
  { value: "lost", label: "Lost" },
] as const;

export type Stage = (typeof STAGES)[number]["value"];

export function isStage(v: unknown): v is Stage {
  return STAGES.some((s) => s.value === v);
}

export function stageLabel(v: string) {
  return STAGES.find((s) => s.value === v)?.label ?? v;
}

// WhatsApp identifies people by their number in international format, digits only
// (e.g. 919876543210). Returns null when the input can't be one.
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, "").replace(/^00/, "");
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

export function normalizeTag(input: string): string | null {
  const tag = input.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 32);
  return tag || null;
}

export type Member = { user_id: string; email: string; role: "owner" | "member" };
