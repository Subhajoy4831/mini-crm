import { normalizePhone } from "@/lib/contacts";

export type ReadPhone = { digits: string | null; assumed: boolean; blocked: boolean };

// A 10-digit number is stored with 91, and the review says that was assumed.
// A ? means a digit was unclear, so the row stays unusable until someone types it.
export function readPhone(raw: string): ReadPhone {
  if (raw.includes("?")) return { digits: null, assumed: false, blocked: true };
  const digits = raw.replace(/\D/g, "").replace(/^00/, "");
  if (digits.length === 10) return { digits: `91${digits}`, assumed: true, blocked: false };
  const normalized = normalizePhone(raw);
  return { digits: normalized, assumed: false, blocked: false };
}
