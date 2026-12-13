"use server";

import { revalidatePath } from "next/cache";
import { requireTeam } from "@/lib/team";

export type TemplateState = { error?: string } | undefined;

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

export async function createTemplate(_prev: TemplateState, fd: FormData): Promise<TemplateState> {
  const { supabase, team, role } = await requireTeam();
  if (role !== "owner") return { error: "Only the team owner can add quick replies." };

  const title = str(fd, "title").slice(0, 80);
  const body = str(fd, "body").slice(0, 4096);
  if (!title || !body) return { error: "Title and message are required." };

  const { error } = await supabase.from("templates").insert({ team_id: team.id, title, body });
  if (error) return { error: error.message };

  revalidatePath("/templates");
  revalidatePath("/inbox");
  return undefined;
}

export async function deleteTemplate(fd: FormData) {
  const { supabase, role } = await requireTeam();
  if (role !== "owner") return;
  await supabase.from("templates").delete().eq("id", str(fd, "id"));
  revalidatePath("/templates");
  revalidatePath("/inbox");
}
