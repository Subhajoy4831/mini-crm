"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireTeam } from "@/lib/team";

export type InviteState = { error?: string; message?: string } | undefined;

export async function inviteMember(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const { supabase, user, team, role } = await requireTeam();
  if (role !== "owner") return { error: "Only the team owner can invite people." };

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email.includes("@")) return { error: "Enter a valid email." };
  if (email === user.email?.toLowerCase()) return { error: "You're already on this team." };

  const { error } = await supabase
    .from("invites")
    .insert({ team_id: team.id, email, invited_by: user.id });

  if (error) {
    if (error.code === "23505") return { error: "That email has already been invited." };
    return { error: error.message };
  }

  revalidatePath("/team");
  return { message: `Invited ${email}. They join by signing up or logging in with that email.` };
}

export async function revokeInvite(formData: FormData) {
  const { supabase } = await requireTeam();
  await supabase.from("invites").delete().eq("id", String(formData.get("id")));
  revalidatePath("/team");
}

export async function removeMember(formData: FormData) {
  const { supabase, team } = await requireTeam();
  await supabase
    .from("team_members")
    .delete()
    .eq("team_id", team.id)
    .eq("user_id", String(formData.get("user_id")));
  revalidatePath("/team");
}

export async function acceptInvite(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invite", { invite_id: String(formData.get("id")) });
  if (error) throw new Error(error.message);
  redirect("/");
}
