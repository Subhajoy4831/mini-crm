"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireTeam } from "@/lib/team";

export type InviteState = { error?: string; message?: string } | undefined;

export async function saveBusinessKind(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const { supabase, team, role } = await requireTeam();
  if (role !== "owner") return { error: "Only the team owner can set the business type." };
  const kind = String(formData.get("business_kind") ?? "").trim().slice(0, 80);
  const { error } = await supabase.from("teams").update({ business_kind: kind || null }).eq("id", team.id);
  if (error) {
    if (/business_kind/i.test(error.message)) return { error: "Apply the knowledge migration before saving a business type." };
    return { error: error.message };
  }
  revalidatePath("/team");
  return { message: kind ? `Saved “${kind}”. Suggested contact details use this.` : "Cleared the business type." };
}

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

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) redirect("/login");

  const emailError = await emailInvite(email, session.access_token);
  revalidatePath("/team");
  if (emailError) {
    return {
      message: `Invited ${email}, but the email was not sent (${emailError}). Tell them to sign up or log in with that address.`,
    };
  }
  return {
    message: `Invited ${email}. We emailed them a sign-in link. They join this team after they sign in with that address.`,
  };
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

export type SyncState = { error?: string; message?: string } | undefined;

export async function syncTemplates(_prev: SyncState, formData: FormData): Promise<SyncState> {
  void formData;
  const { supabase, role } = await requireTeam();
  if (role !== "owner") return { error: "Only the team owner can sync templates." };

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) redirect("/login");

  const apiUrl = process.env.API_URL;
  if (!apiUrl) return { error: "API_URL is not set for the web app." };

  let response: Response;
  try {
    response = await fetch(`${apiUrl.replace(/\/$/, "")}/whatsapp/templates/sync`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
  } catch {
    return { error: "Could not reach the API. Is it running on port 4000?" };
  }

  const data = (await response.json().catch(() => null)) as { detail?: unknown; count?: number } | null;
  if (!response.ok) return { error: detailMessage(data?.detail) };
  revalidatePath("/team");
  revalidatePath("/inbox");
  const count = typeof data?.count === "number" ? data.count : 0;
  return { message: count === 1 ? "Synced 1 template." : `Synced ${count} templates.` };
}

export async function connectWhatsapp(input: {
  code: string;
  phoneNumberId: string;
  wabaId: string;
}): Promise<{ error?: string; warning?: string }> {
  const { supabase, role } = await requireTeam();
  if (role !== "owner") return { error: "Only the team owner can connect a WhatsApp number." };

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) redirect("/login");

  const apiUrl = process.env.API_URL;
  if (!apiUrl) return { error: "API_URL is not set for the web app." };

  let response: Response;
  try {
    response = await fetch(`${apiUrl.replace(/\/$/, "")}/whatsapp/connect`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        code: input.code,
        phone_number_id: input.phoneNumberId,
        waba_id: input.wabaId,
      }),
    });
  } catch {
    return { error: "Could not reach the API. Is it running on port 4000?" };
  }

  const data = (await response.json().catch(() => null)) as { detail?: unknown; warning?: string | null } | null;
  if (!response.ok) return { error: detailMessage(data?.detail) };
  revalidatePath("/team");
  return { warning: data?.warning || undefined };
}

async function emailInvite(email: string, accessToken: string): Promise<string | null> {
  const apiUrl = process.env.API_URL;
  if (!apiUrl) return "the web app has no API_URL";

  let response: Response;
  try {
    response = await fetch(`${apiUrl.replace(/\/$/, "")}/invites/email`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email }),
    });
  } catch {
    return "the API is not running";
  }

  if (response.ok) return null;
  const data = (await response.json().catch(() => null)) as { detail?: unknown } | null;
  return detailMessage(data?.detail);
}

function detailMessage(detail: unknown): string {
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail) && detail[0] && typeof detail[0] === "object" && "msg" in detail[0]) {
    return String((detail[0] as { msg: unknown }).msg);
  }
  return "Something went wrong.";
}

export async function acceptInvite(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invite", { invite_id: String(formData.get("id")) });
  if (error) throw new Error(error.message);
  redirect("/");
}
