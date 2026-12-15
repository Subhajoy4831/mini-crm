"use server";

import { redirect } from "next/navigation";
import { readCitation, type Citation } from "@/lib/citation";
import { changeContact, cleanOutcome } from "@/lib/contact-change";
import { isStage, normalizeTag } from "@/lib/contacts";
import { requireTeam } from "@/lib/team";
import { refreshContact } from "@/lib/refresh";

export type DraftResult = { draft?: string; citations?: Citation[]; error?: string };
export type SummaryResult = { summary?: string; error?: string };
export type FollowUpSuggestion = { due_at: string; note: string };
export type FollowUpResult = { suggestion?: FollowUpSuggestion | null; error?: string };
export type StageSuggestion = { stage: string | null; tag: string | null; reason: string };
export type StageResult = { suggestion?: StageSuggestion | null; error?: string };
export type QuickReplyMatch = { id: string; title: string; reason: string };
export type QuickReplyResult = { template?: QuickReplyMatch | null; error?: string };
export type ReadingField = { label: string; value: string; quote: string; page: number; unsure: boolean };
export type ReadingResult = {
  reading?: string;
  classification?: "id" | "medical" | "business";
  fileName?: string;
  fields?: ReadingField[];
  stage?: string | null;
  tag?: string | null;
  followUp?: FollowUpSuggestion | null;
  error?: string;
};
export type DayAction = "reply" | "remind" | "assign";
export type DayItem = {
  contact_id: string;
  name: string;
  why: string;
  action: DayAction;
  due_at?: string;
  note?: string;
};
export type DayResult = { items?: DayItem[]; error?: string };

export async function draftReply(contactId: string): Promise<DraftResult> {
  const data = await postAi("/ai/draft", contactId);
  if (data.error) return { error: data.error };
  if (typeof data.draft !== "string") return { error: "Could not draft a reply." };
  const citations = Array.isArray(data.citations)
    ? data.citations.map(readCitation).filter((item): item is Citation => item !== null)
    : [];
  return { draft: data.draft, citations };
}

export async function summarizeContact(contactId: string): Promise<SummaryResult> {
  const data = await postAi("/ai/summary", contactId);
  if (data.error) return { error: data.error };
  return typeof data.summary === "string" ? { summary: data.summary } : { error: "Could not summarize." };
}

export async function suggestFollowUp(contactId: string): Promise<FollowUpResult> {
  const data = await postAi("/ai/follow-up", contactId);
  if (data.error) return { error: data.error };
  const suggestion = data.suggestion;
  if (suggestion === null || suggestion === undefined) return { suggestion: null };
  if (
    typeof suggestion === "object" &&
    suggestion !== null &&
    "due_at" in suggestion &&
    "note" in suggestion &&
    typeof suggestion.due_at === "string" &&
    typeof suggestion.note === "string"
  ) {
    return { suggestion: { due_at: suggestion.due_at, note: suggestion.note } };
  }
  return { error: "Could not read a follow-up suggestion." };
}

export async function readCustomerFile(
  messageId: string,
  options?: { classification?: string; label?: string },
): Promise<ReadingResult> {
  const extra: Record<string, string> = { message_id: messageId };
  if (options?.classification) extra.classification = options.classification;
  if (options?.label) extra.label = options.label;
  const data = await postAi("/ai/read-file", undefined, extra);
  if (data.error) return { error: data.error };
  if (typeof data.reading !== "string") return { error: "Could not read that file." };
  const classification = data.classification === "id" || data.classification === "medical" ? data.classification : "business";
  const fields = Array.isArray(data.fields) ? data.fields.flatMap(readField) : [];
  const follow = data.follow_up;
  let followUp: FollowUpSuggestion | null = null;
  if (follow && typeof follow === "object" && "due_at" in follow && "note" in follow) {
    const row = follow as { due_at?: unknown; note?: unknown };
    if (typeof row.due_at === "string" && typeof row.note === "string") followUp = { due_at: row.due_at, note: row.note };
  }
  return {
    reading: data.reading,
    classification,
    fileName: typeof data.file_name === "string" ? data.file_name : "file",
    fields: classification === "business" ? fields : [],
    stage: typeof data.stage === "string" ? data.stage : null,
    tag: typeof data.tag === "string" ? data.tag : null,
    followUp: classification === "business" ? followUp : null,
  };
}

function readField(value: unknown): ReadingField[] {
  if (!value || typeof value !== "object") return [];
  const row = value as Record<string, unknown>;
  if (typeof row.label !== "string" || typeof row.value !== "string" || typeof row.quote !== "string") return [];
  return [{ label: row.label, value: row.value, quote: row.quote, page: typeof row.page === "number" ? row.page : 1, unsure: row.unsure === true }];
}

export async function suggestStage(contactId: string): Promise<StageResult> {
  const data = await postAi("/ai/stage", contactId);
  if (data.error) return { error: data.error };
  const suggestion = data.suggestion;
  if (suggestion === null || suggestion === undefined) return { suggestion: null };
  if (suggestion && typeof suggestion === "object") {
    const stage = "stage" in suggestion ? suggestion.stage : null;
    const tag = "tag" in suggestion ? suggestion.tag : null;
    const reason = "reason" in suggestion && typeof suggestion.reason === "string" ? suggestion.reason : "";
    return {
      suggestion: {
        stage: typeof stage === "string" ? stage : null,
        tag: typeof tag === "string" ? tag : null,
        reason,
      },
    };
  }
  return { error: "Could not read a stage suggestion." };
}

export async function suggestQuickReply(contactId: string): Promise<QuickReplyResult> {
  const data = await postAi("/ai/quick-reply", contactId);
  if (data.error) return { error: data.error };
  const template = data.template;
  if (template === null || template === undefined) return { template: null };
  if (
    template &&
    typeof template === "object" &&
    "id" in template &&
    "title" in template &&
    typeof template.id === "string" &&
    typeof template.title === "string"
  ) {
    const reason = "reason" in template && typeof template.reason === "string" ? template.reason : "";
    return { template: { id: template.id, title: template.title, reason } };
  }
  return { error: "Could not read a quick reply match." };
}

export async function dayPlan(): Promise<DayResult> {
  const data = await postAi("/ai/brief");
  if (data.error) return { error: data.error };
  if (!Array.isArray(data.items)) return { error: "Could not read today's list." };
  const items: DayItem[] = [];
  for (const entry of data.items) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    if (typeof row.contact_id !== "string" || typeof row.name !== "string" || typeof row.why !== "string") continue;
    if (row.action !== "reply" && row.action !== "remind" && row.action !== "assign") continue;
    const item: DayItem = {
      contact_id: row.contact_id,
      name: row.name,
      why: row.why,
      action: row.action,
    };
    if (row.action === "remind") {
      if (typeof row.due_at !== "string" || typeof row.note !== "string") continue;
      item.due_at = row.due_at;
      item.note = row.note;
    }
    items.push(item);
  }
  return { items };
}

export async function takeLead(contactId: string): Promise<{ error?: string }> {
  const { supabase, user, team } = await requireTeam();
  const { data: contact } = await supabase
    .from("contacts")
    .select("id, assignee_id")
    .eq("id", contactId)
    .eq("team_id", team.id)
    .maybeSingle();
  if (!contact) return { error: "Contact not found." };
  if (contact.assignee_id) return { error: "This lead already has an owner." };
  const result = await changeContact(supabase, {
    contactId,
    kind: "owner",
    source: "hand",
    assigneeId: user.id,
  });
  if (result.error) return result;
  refreshContact(contactId);
  return {};
}

export async function saveSummaryNote(contactId: string, summary: string): Promise<{ error?: string }> {
  const body = summary.trim().slice(0, 2000);
  if (!body) return { error: "There is no summary to save." };
  const { supabase, user, team } = await requireTeam();
  const { data: contact } = await supabase
    .from("contacts")
    .select("id")
    .eq("id", contactId)
    .eq("team_id", team.id)
    .maybeSingle();
  if (!contact) return { error: "Contact not found." };
  const { error } = await supabase.from("notes").insert({
    team_id: team.id,
    contact_id: contactId,
    author_id: user.id,
    body,
  });
  if (error) return { error: error.message };
  refreshContact(contactId);
  return {};
}

export async function acceptStage(
  contactId: string,
  stage: string,
  outcome?: { reason?: string | null; note?: string | null },
): Promise<{ error?: string }> {
  if (!isStage(stage)) return { error: "That stage is not one of the four." };
  const cleaned = cleanOutcome(stage, outcome?.reason ?? null, outcome?.note ?? null);
  if (cleaned.error) return { error: cleaned.error };
  const { supabase, team } = await requireTeam();
  const { data: contact } = await supabase
    .from("contacts")
    .select("id")
    .eq("id", contactId)
    .eq("team_id", team.id)
    .maybeSingle();
  if (!contact) return { error: "Contact not found." };
  const result = await changeContact(supabase, {
    contactId,
    kind: "stage",
    source: "ai",
    stage,
    reason: cleaned.reason,
    note: cleaned.note,
  });
  if (result.error) return result;
  refreshContact(contactId);
  return {};
}

export async function acceptTag(contactId: string, raw: string): Promise<{ error?: string }> {
  const tag = normalizeTag(raw);
  if (!tag) return { error: "That tag is empty." };
  const { supabase, team } = await requireTeam();
  const { data: contact } = await supabase
    .from("contacts")
    .select("id")
    .eq("id", contactId)
    .eq("team_id", team.id)
    .maybeSingle();
  if (!contact) return { error: "Contact not found." };
  const result = await changeContact(supabase, { contactId, kind: "tag_added", source: "ai", tag });
  if (result.error) return result;
  refreshContact(contactId);
  return {};
}

export async function acceptDocumentDetails(
  contactId: string,
  fileName: string,
  summary: string,
  fields: ReadingField[],
  medical: boolean,
): Promise<{ error?: string }> {
  const { supabase, user, team } = await requireTeam();
  const { data: contact } = await supabase.from("contacts").select("id").eq("id", contactId).eq("team_id", team.id).maybeSingle();
  if (!contact) return { error: "Contact not found." };
  const kept: ReadingField[] = [];
  for (const field of fields) {
    const label = field.label.trim().slice(0, 80);
    const value = field.value.trim().slice(0, 200);
    if (!label || !value || medical) continue;
    const recorded = await supabase.rpc("record_contact_detail", {
      p_contact_id: contactId,
      p_label: label,
      p_value: value,
      p_file_name: fileName.slice(0, 120),
      p_page: field.page,
      p_quote: field.quote.slice(0, 400),
    });
    if (recorded.error) {
      if (/record_contact_detail|contact_details|schema cache/i.test(recorded.error.message)) {
        return { error: "Apply the contact details migration before saving these." };
      }
      return { error: recorded.error.message };
    }
    kept.push({ ...field, label, value });
  }
  const lines = kept.map((field) => `${field.label}: ${field.value}`);
  const body = medical
    ? `Not medical advice.\n${summary.trim()}`
    : [`From document: ${fileName}`, summary.trim(), ...lines].filter(Boolean).join("\n");
  if (!body.trim()) return { error: "Nothing to save." };
  const note = await supabase.from("notes").insert({
    team_id: team.id,
    contact_id: contactId,
    author_id: user.id,
    body: body.slice(0, 4000),
  });
  if (note.error) return { error: note.error.message };
  refreshContact(contactId);
  return {};
}

export async function acceptFollowUp(contactId: string, dueAt: string, note: string): Promise<{ error?: string }> {
  const { supabase, user, team } = await requireTeam();
  const { data: contact } = await supabase
    .from("contacts")
    .select("id")
    .eq("id", contactId)
    .eq("team_id", team.id)
    .maybeSingle();
  if (!contact) return { error: "Contact not found." };

  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return { error: "That follow-up time is not usable." };

  const { error } = await supabase.from("reminders").insert({
    team_id: team.id,
    contact_id: contactId,
    assignee_id: user.id,
    due_at: due.toISOString(),
    note: note.trim() || null,
  });
  if (error) return { error: error.message };
  refreshContact(contactId);
  return {};
}

async function postAi(
  path: string,
  contactId?: string,
  extra?: Record<string, string>,
): Promise<Record<string, unknown> & { error?: string }> {
  const { supabase } = await requireTeam();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) redirect("/login");

  const apiUrl = process.env.API_URL;
  if (!apiUrl) return { error: "API_URL is not set for the web app." };

  let response: Response;
  try {
    response = await fetch(`${apiUrl.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...(contactId ? { contact_id: contactId } : {}), ...extra }),
    });
  } catch {
    return { error: "Could not reach the API. Is it running on port 4000?" };
  }

  const data = (await response.json().catch(() => null)) as { detail?: unknown } | null;
  if (!response.ok) return { error: detailMessage(data?.detail) };
  return (data ?? {}) as Record<string, unknown>;
}

function detailMessage(detail: unknown): string {
  if (typeof detail === "string") return detail;
  return "Something went wrong with the assist.";
}
