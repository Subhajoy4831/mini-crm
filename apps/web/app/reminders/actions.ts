"use server";

import { requireTeam } from "@/lib/team";
import { refreshContact } from "@/lib/refresh";

export type ReminderState = { error?: string } | undefined;

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

export async function createReminder(_prev: ReminderState, fd: FormData): Promise<ReminderState> {
  const { supabase, user, team } = await requireTeam();
  const contactId = str(fd, "contact_id");
  const { data: contact } = await supabase
    .from("contacts")
    .select("id")
    .eq("id", contactId)
    .eq("team_id", team.id)
    .maybeSingle();
  if (!contact) return { error: "Contact not found." };

  const due = new Date(str(fd, "due_at"));
  if (Number.isNaN(due.getTime())) return { error: "Pick a due time." };

  const assignee = str(fd, "assignee_id") || user.id;
  const { data: members } = await supabase
    .from("team_members")
    .select("user_id")
    .eq("team_id", team.id)
    .eq("user_id", assignee);
  if (!members?.length) return { error: "Assignee must be on the team." };

  const note = str(fd, "note");
  const { error } = await supabase.from("reminders").insert({
    team_id: team.id,
    contact_id: contactId,
    assignee_id: assignee,
    due_at: due.toISOString(),
    note: note || null,
  });
  if (error) return { error: error.message };

  refreshContact(contactId);
  return undefined;
}

export async function completeReminder(fd: FormData) {
  const { supabase } = await requireTeam();
  const contactId = str(fd, "contact_id");
  await supabase
    .from("reminders")
    .update({ done_at: new Date().toISOString() })
    .eq("id", str(fd, "id"));
  if (contactId) refreshContact(contactId);
}
