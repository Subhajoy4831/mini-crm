"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireTeam } from "@/lib/team";
import { isStage, normalizePhone, normalizeTag } from "@/lib/contacts";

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
  revalidatePath(`/contacts/${id}`);
  return undefined;
}

export async function setStage(fd: FormData) {
  const { supabase } = await requireTeam();
  const stage = str(fd, "stage");
  if (!isStage(stage)) return;
  const id = str(fd, "id");
  await supabase.from("contacts").update({ stage }).eq("id", id);
  revalidatePath("/contacts");
  revalidatePath(`/contacts/${id}`);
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
  await supabase.from("contacts").update({ assignee_id: assignee }).eq("id", id);
  revalidatePath("/contacts");
  revalidatePath(`/contacts/${id}`);
}

async function updateTags(id: string, change: (tags: string[]) => string[]) {
  const { supabase } = await requireTeam();
  const { data } = await supabase.from("contacts").select("tags").eq("id", id).single();
  if (!data) return;
  await supabase.from("contacts").update({ tags: change(data.tags) }).eq("id", id);
  revalidatePath("/contacts");
  revalidatePath(`/contacts/${id}`);
}

export async function addTag(fd: FormData) {
  const tag = normalizeTag(str(fd, "tag"));
  if (!tag) return;
  await updateTags(str(fd, "id"), (tags) => (tags.includes(tag) ? tags : [...tags, tag]));
}

export async function removeTag(fd: FormData) {
  const tag = str(fd, "tag");
  await updateTags(str(fd, "id"), (tags) => tags.filter((t) => t !== tag));
}

export async function addNote(fd: FormData) {
  const { supabase, user, team } = await requireTeam();
  const body = str(fd, "body");
  const id = str(fd, "id");
  if (!body) return;
  await supabase
    .from("notes")
    .insert({ team_id: team.id, contact_id: id, author_id: user.id, body });
  revalidatePath(`/contacts/${id}`);
}

export async function deleteNote(fd: FormData) {
  const { supabase, user } = await requireTeam();
  await supabase.from("notes").delete().eq("id", str(fd, "note_id")).eq("author_id", user.id);
  revalidatePath(`/contacts/${str(fd, "id")}`);
}

export async function deleteContact(fd: FormData) {
  const { supabase } = await requireTeam();
  await supabase.from("contacts").delete().eq("id", str(fd, "id"));
  revalidatePath("/contacts");
  redirect("/contacts");
}
