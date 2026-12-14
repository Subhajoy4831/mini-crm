"use server";

import { redirect } from "next/navigation";
import { requireTeam } from "@/lib/team";
import { refreshContact } from "@/lib/refresh";

export type SendState = { error?: string; ok?: boolean } | undefined;

export async function sendReply(_prev: SendState, formData: FormData): Promise<SendState> {
  const { supabase } = await requireTeam();
  const contactId = String(formData.get("contact_id") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  if (!contactId || !body) return { error: "Write a message first." };

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) redirect("/login");

  const apiUrl = process.env.API_URL;
  if (!apiUrl) return { error: "API_URL is not set for the web app." };

  let response: Response;
  try {
    response = await fetch(`${apiUrl.replace(/\/$/, "")}/messages/send`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ contact_id: contactId, body }),
    });
  } catch {
    return { error: "Could not reach the API. Is it running on port 4000?" };
  }

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    if (savedAnyway(data?.detail)) refreshContact(contactId);
    return { error: detailMessage(data?.detail) };
  }

  refreshContact(contactId);
  return { ok: true };
}

export async function sendTemplate(_prev: SendState, formData: FormData): Promise<SendState> {
  const { supabase } = await requireTeam();
  const contactId = String(formData.get("contact_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const language = String(formData.get("language") ?? "").trim();
  let values: unknown;
  try {
    values = JSON.parse(String(formData.get("values") ?? "[]"));
  } catch {
    return { error: "Fill in every blank." };
  }
  if (!contactId || !name || !language || !Array.isArray(values) || values.some((item) => typeof item !== "string")) {
    return { error: "Choose a template and fill in every blank." };
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) redirect("/login");

  const apiUrl = process.env.API_URL;
  if (!apiUrl) return { error: "API_URL is not set for the web app." };

  let response: Response;
  try {
    response = await fetch(`${apiUrl.replace(/\/$/, "")}/messages/send-template`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ contact_id: contactId, name, language, values }),
    });
  } catch {
    return { error: "Could not reach the API. Is it running on port 4000?" };
  }

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    if (savedAnyway(data?.detail)) refreshContact(contactId);
    return { error: detailMessage(data?.detail) };
  }

  refreshContact(contactId);
  return { ok: true };
}

function detailMessage(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && "message" in detail) {
    return String((detail as { message: unknown }).message);
  }
  if (Array.isArray(detail) && detail[0] && typeof detail[0] === "object" && "msg" in detail[0]) {
    return String((detail[0] as { msg: unknown }).msg);
  }
  return "Could not send the message.";
}

function savedAnyway(detail: unknown): boolean {
  return Boolean(detail && typeof detail === "object" && "saved" in detail && (detail as { saved: unknown }).saved);
}
