"use server";

import { redirect } from "next/navigation";
import { requireTeam } from "@/lib/team";
import { refreshContact } from "@/lib/refresh";

export type DraftResult = { draft?: string; error?: string };
export type SummaryResult = { summary?: string; error?: string };
export type FollowUpSuggestion = { due_at: string; note: string };
export type FollowUpResult = { suggestion?: FollowUpSuggestion | null; error?: string };

export async function draftReply(contactId: string): Promise<DraftResult> {
  const data = await postAi("/ai/draft", contactId);
  if (data.error) return { error: data.error };
  return typeof data.draft === "string" ? { draft: data.draft } : { error: "Could not draft a reply." };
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

async function postAi(path: string, contactId: string): Promise<Record<string, unknown> & { error?: string }> {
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
      body: JSON.stringify({ contact_id: contactId }),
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
