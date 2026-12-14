import type { createClient } from "@/lib/supabase/server";
import { isStage, type Stage } from "@/lib/contacts";
import { reasonValue } from "@/lib/history";

type Db = Awaited<ReturnType<typeof createClient>>;

export type ChangeSource = "hand" | "ai" | "import";

type Change =
  | { contactId: string; kind: "created"; source: ChangeSource }
  | { contactId: string; kind: "stage"; source: ChangeSource; stage: Stage; reason: string | null; note: string | null }
  | { contactId: string; kind: "owner"; source: ChangeSource; assigneeId: string | null }
  | { contactId: string; kind: "tag_added" | "tag_removed"; source: ChangeSource; tag: string };

export async function changeContact(supabase: Db, change: Change): Promise<{ error?: string }> {
  const args = {
    p_contact_id: change.contactId,
    p_kind: change.kind,
    p_source: change.source,
    p_stage: change.kind === "stage" ? change.stage : null,
    p_assignee_id: change.kind === "owner" ? change.assigneeId : null,
    p_tag: change.kind === "tag_added" || change.kind === "tag_removed" ? change.tag : null,
    p_reason: change.kind === "stage" ? change.reason : null,
    p_reason_note: change.kind === "stage" ? cleanNote(change.note) : null,
  };
  const recorded = await supabase.rpc("record_contact_event", args);
  if (!recorded.error) return {};
  if (!missingHistory(recorded.error.message)) return { error: recorded.error.message };
  return fallback(supabase, change);
}

export async function recordImported(supabase: Db, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await supabase.rpc("record_imported_contacts", { p_ids: ids });
}

export function cleanOutcome(stage: Stage, reason: string | null, note: string | null): { reason: string | null; note: string | null; error?: string } {
  if (stage !== "won" && stage !== "lost") return { reason: null, note: null };
  if (reason) {
    const value = reasonValue(stage, reason);
    if (!value) return { reason: null, note: null, error: "Choose a reason from the list." };
    return { reason: value, note: cleanNote(note) };
  }
  return { reason: null, note: cleanNote(note) };
}

function cleanNote(note: string | null): string | null {
  const text = (note ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
  return text || null;
}

function missingHistory(message: string): boolean {
  return /record_contact_event|record_imported_contacts|contact_events|outcome_reason|schema cache|could not find the function/i.test(message);
}

async function fallback(supabase: Db, change: Change): Promise<{ error?: string }> {
  if (change.kind === "created") return {};
  if (change.kind === "stage") {
    const outcome = cleanOutcome(change.stage, change.reason, change.note);
    if (outcome.error) return { error: outcome.error };
    const full = await supabase
      .from("contacts")
      .update({ stage: change.stage, outcome_reason: outcome.reason, outcome_note: outcome.note })
      .eq("id", change.contactId);
    if (!full.error) return {};
    if (!/outcome_/i.test(full.error.message)) return { error: full.error.message };
    const plain = await supabase.from("contacts").update({ stage: change.stage }).eq("id", change.contactId);
    return plain.error ? { error: plain.error.message } : {};
  }
  if (change.kind === "owner") {
    const result = await supabase.from("contacts").update({ assignee_id: change.assigneeId }).eq("id", change.contactId);
    return result.error ? { error: result.error.message } : {};
  }
  const { data } = await supabase.from("contacts").select("tags").eq("id", change.contactId).single();
  if (!data) return { error: "Contact not found." };
  const tags = Array.isArray(data.tags) ? data.tags.map(String) : [];
  const next =
    change.kind === "tag_added"
      ? tags.includes(change.tag)
        ? tags
        : [...tags, change.tag]
      : tags.filter((tag) => tag !== change.tag);
  if (next.length === tags.length && next.every((tag, index) => tag === tags[index])) return {};
  const result = await supabase.from("contacts").update({ tags: next }).eq("id", change.contactId);
  return result.error ? { error: result.error.message } : {};
}

export function stageOrError(value: string): Stage | { error: string } {
  if (!isStage(value)) return { error: "That stage is not one of the four." };
  return value;
}
