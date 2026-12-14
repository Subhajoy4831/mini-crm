"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireTeam } from "@/lib/team";
import { normalizePhone, normalizeTag, type Member } from "@/lib/contacts";
import { changeContact, cleanOutcome, recordImported } from "@/lib/contact-change";
import { planContactImport } from "@/lib/csv-contacts";
import { refreshContact } from "@/lib/refresh";

export type FormState = { error?: string } | undefined;

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

export async function createContact(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase, team } = await requireTeam();
  const phone = normalizePhone(str(fd, "phone"));
  if (!phone) return { error: "Enter the number with country code, e.g. +91 98765 43210." };

  const { data, error } = await supabase
    .from("contacts")
    .insert({ team_id: team.id, phone, name: str(fd, "name") || null })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") return { error: "A contact with this number already exists." };
    return { error: error.message };
  }
  await changeContact(supabase, { contactId: data.id, kind: "created", source: "hand" });
  redirect(`/contacts/${data.id}`);
}

export async function updateDetails(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireTeam();
  const id = str(fd, "id");
  const phone = normalizePhone(str(fd, "phone"));
  if (!phone) return { error: "Enter the number with country code, e.g. +91 98765 43210." };

  const { error } = await supabase
    .from("contacts")
    .update({ phone, name: str(fd, "name") || null })
    .eq("id", id);

  if (error) {
    if (error.code === "23505") return { error: "Another contact already has this number." };
    return { error: error.message };
  }
  refreshContact(id);
  return undefined;
}

export async function saveStage(
  contactId: string,
  stage: string,
  source: "hand" | "ai",
  reason: string | null,
  note: string | null,
): Promise<{ error?: string }> {
  const { supabase, team } = await requireTeam();
  if (stage !== "new" && stage !== "in_talks" && stage !== "won" && stage !== "lost") {
    return { error: "That stage is not one of the four." };
  }
  const outcome = cleanOutcome(stage, reason, note);
  if (outcome.error) return { error: outcome.error };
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
    source,
    stage,
    reason: outcome.reason,
    note: outcome.note,
  });
  if (result.error) return result;
  refreshContact(contactId);
  return {};
}

export async function setAssignee(fd: FormData) {
  const { supabase, team } = await requireTeam();
  const id = str(fd, "id");
  const assignee = str(fd, "assignee_id") || null;
  // RLS doesn't stop assigning to a non-member, so check against the team list.
  if (assignee) {
    const { data } = await supabase
      .from("team_members")
      .select("user_id")
      .eq("team_id", team.id)
      .eq("user_id", assignee);
    if (!data?.length) return;
  }
  const result = await changeContact(supabase, {
    contactId: id,
    kind: "owner",
    source: "hand",
    assigneeId: assignee,
  });
  if (!result.error) refreshContact(id);
}

export async function addTag(fd: FormData) {
  const tag = normalizeTag(str(fd, "tag"));
  const id = str(fd, "id");
  if (!tag) return;
  const { supabase } = await requireTeam();
  const result = await changeContact(supabase, { contactId: id, kind: "tag_added", source: "hand", tag });
  if (!result.error) refreshContact(id);
}

export async function removeTag(fd: FormData) {
  const tag = normalizeTag(str(fd, "tag"));
  const id = str(fd, "id");
  if (!tag) return;
  const { supabase } = await requireTeam();
  const result = await changeContact(supabase, { contactId: id, kind: "tag_removed", source: "hand", tag });
  if (!result.error) refreshContact(id);
}

export async function addNote(fd: FormData) {
  const { supabase, user, team } = await requireTeam();
  const body = str(fd, "body");
  const id = str(fd, "id");
  if (!body) return;
  await supabase
    .from("notes")
    .insert({ team_id: team.id, contact_id: id, author_id: user.id, body });
  refreshContact(id);
}

export async function deleteNote(fd: FormData) {
  const { supabase, user } = await requireTeam();
  await supabase.from("notes").delete().eq("id", str(fd, "note_id")).eq("author_id", user.id);
  refreshContact(str(fd, "id"));
}

export type ImportState =
  | { error?: string; added?: number; skipped?: number; problems?: string[] }
  | undefined;

export async function importContacts(_prev: ImportState, fd: FormData): Promise<ImportState> {
  const { supabase, team } = await requireTeam();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file." };
  if (!file.name.toLowerCase().endsWith(".csv")) return { error: "Upload a .csv file." };
  if (file.size > 1_000_000) return { error: "The file is larger than 1 MB." };

  const phones = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("contacts")
      .select("phone")
      .eq("team_id", team.id)
      .range(from, from + 999);
    if (error) return { error: error.message };
    for (const row of data ?? []) phones.add(String(row.phone));
    if (!data || data.length < 1000) break;
  }

  const { data: membersData, error: membersError } = await supabase.rpc("team_members_with_email", {
    t: team.id,
  });
  if (membersError) return { error: membersError.message };
  const members = (membersData ?? []) as Member[];
  const byEmail = new Map(members.map((member) => [member.email.toLowerCase(), member.user_id]));

  const plan = planContactImport(await file.text(), phones, new Set(byEmail.keys()));
  if (plan.error) return { error: plan.error };
  if (plan.contacts.length === 0 && plan.skipped === 0 && plan.problems.length === 0) {
    return { error: "The file has a header and no contacts." };
  }

  const rows = plan.contacts.map((contact) => ({
    team_id: team.id,
    phone: contact.phone,
    name: contact.name,
    stage: contact.stage,
    assignee_id: contact.assigneeEmail ? (byEmail.get(contact.assigneeEmail) ?? null) : null,
    tags: contact.tags,
    outcome_reason: contact.outcomeReason,
    outcome_note: contact.outcomeNote,
  }));

  for (let index = 0; index < rows.length; index += 100) {
    const chunk = rows.slice(index, index + 100);
    const saved = await insertContacts(supabase, chunk);
    if (saved.error) {
      if (saved.code === "23505") {
        return {
          error: "A number in this file was just added. Import the file again to skip it.",
          skipped: plan.skipped,
          problems: plan.problems,
        };
      }
      return { error: saved.error, skipped: plan.skipped, problems: plan.problems };
    }
    await recordImported(supabase, saved.ids);
  }

  revalidatePath("/");
  revalidatePath("/inbox");
  revalidatePath("/contacts");
  return { added: rows.length, skipped: plan.skipped, problems: plan.problems };
}

async function insertContacts(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  rows: Record<string, unknown>[],
): Promise<{ ids: string[]; error?: string; code?: string }> {
  const full = await supabase.from("contacts").insert(rows).select("id");
  if (!full.error) return { ids: (full.data ?? []).map((row) => row.id) };
  if (!/outcome_/i.test(full.error.message)) return { error: full.error.message, code: full.error.code, ids: [] };
  const plain = rows.map((row) => {
    const copy = { ...row };
    delete copy.outcome_reason;
    delete copy.outcome_note;
    return copy;
  });
  const retry = await supabase.from("contacts").insert(plain).select("id");
  if (retry.error) return { error: retry.error.message, code: retry.error.code, ids: [] };
  return { ids: (retry.data ?? []).map((row) => row.id) };
}

export async function deleteContact(fd: FormData) {
  const { supabase } = await requireTeam();
  const id = str(fd, "id");
  await supabase.from("contacts").delete().eq("id", id);
  refreshContact(id);
  redirect("/contacts");
}
