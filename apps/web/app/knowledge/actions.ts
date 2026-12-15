"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readCitation, type Citation } from "@/lib/citation";
import { requireTeam } from "@/lib/team";

export type UploadState = { error?: string; message?: string } | undefined;
export type AskState = { error?: string; answer?: string; citations?: Citation[]; blank?: string };

const MAX_BYTES = 10 * 1024 * 1024;
const CURRENT_CAP = 50;

const ALLOWED = new Map<string, string>([
  ["application/pdf", "pdf"],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx"],
  ["text/plain", "txt"],
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
]);

export async function uploadKnowledge(_prev: UploadState, formData: FormData): Promise<UploadState> {
  const { supabase, user, team, role } = await requireTeam();
  if (role !== "owner") return { error: "Only the team owner can add a document." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a PDF, Word file, photo, or text file." };
  if (file.size > MAX_BYTES) return { error: "That file is larger than 10 MB." };
  const mime = allowedMime(file);
  if (!mime) return { error: "Use a PDF, a Word file (.docx), a photo, or a plain text file." };

  const replaceId = String(formData.get("replace_id") ?? "").trim();
  let previous: { id: string } | null = null;
  if (replaceId) {
    const { data } = await supabase
      .from("knowledge_documents")
      .select("id")
      .eq("id", replaceId)
      .eq("team_id", team.id)
      .maybeSingle();
    if (!data) return { error: "That document is no longer on the team." };
    previous = data;
  } else {
    const { count, error } = await supabase
      .from("knowledge_documents")
      .select("id", { count: "exact", head: true })
      .eq("team_id", team.id)
      .eq("is_current", true);
    if (error) return { error: migrationHint(error.message) };
    if ((count ?? 0) >= CURRENT_CAP) return { error: "This team already has 50 documents. Remove one, or replace it." };
  }

  const id = crypto.randomUUID();
  const name = file.name.slice(0, 120) || "Document";
  const path = `${team.id}/${id}/${safeFileName(name)}`;
  const validUntil = dateOrNull(String(formData.get("valid_until") ?? ""));
  const { error: insertError } = await supabase.from("knowledge_documents").insert({
    id,
    team_id: team.id,
    name,
    storage_path: path,
    mime,
    byte_size: file.size,
    status: "reading",
    valid_until: validUntil,
    uploaded_by: user.id,
    version_of: previous?.id ?? null,
    is_current: true,
  });
  if (insertError) return { error: migrationHint(insertError.message) };

  const uploaded = await supabase.storage.from("knowledge").upload(path, file, { contentType: mime, upsert: false });
  if (uploaded.error) {
    await supabase.from("knowledge_documents").delete().eq("id", id);
    return { error: uploaded.error.message };
  }

  if (previous) {
    await supabase.from("knowledge_documents").update({ is_current: false }).eq("id", previous.id);
  }

  const read = await postKnowledge("/knowledge/read", { document_id: id });
  if (read.error) {
    await supabase.from("knowledge_documents").update({ status: "failed", error: read.error }).eq("id", id);
    revalidatePath("/knowledge");
    return { error: read.error };
  }

  revalidatePath("/knowledge");
  return { message: previous ? "The new version is ready. Answers use this one." : "Document ready." };
}

export async function deleteKnowledge(formData: FormData): Promise<void> {
  const { supabase, role } = await requireTeam();
  if (role !== "owner") return;
  const id = String(formData.get("id") ?? "");
  const { data } = await supabase.from("knowledge_documents").select("id, storage_path, version_of, is_current").eq("id", id).maybeSingle();
  if (!data) return;
  await supabase.storage.from("knowledge").remove([data.storage_path]);
  await supabase.from("knowledge_documents").delete().eq("id", id);
  if (data.is_current && data.version_of) {
    await supabase.from("knowledge_documents").update({ is_current: true }).eq("id", data.version_of);
  }
  revalidatePath("/knowledge");
}

export async function askKnowledge(question: string): Promise<AskState> {
  const trimmed = question.trim();
  if (trimmed.length < 2) return { error: "Ask a question about your documents." };
  const data = await postKnowledge("/knowledge/ask", { question: trimmed });
  if (data.error) return { error: data.error };
  const answer = typeof data.answer === "string" ? data.answer : "";
  if (!answer) return { error: "No answer came back." };
  const citations = Array.isArray(data.citations)
    ? data.citations.map(readCitation).filter((item): item is Citation => item !== null)
    : [];
  const blank = typeof data.blank === "string" ? data.blank : "";
  return { answer, citations, blank };
}

export async function acceptSuggestion(id: string, question: string, answer: string): Promise<{ error?: string }> {
  const { supabase, team, role } = await requireTeam();
  if (role !== "owner") return { error: "Only the team owner can add quick replies." };
  const title = question.trim().slice(0, 80);
  const body = answer.trim().slice(0, 4096);
  if (!title || !body) return { error: "A question and an answer are required." };
  const { data: suggestion } = await supabase
    .from("knowledge_suggestions")
    .select("id")
    .eq("id", id)
    .eq("team_id", team.id)
    .maybeSingle();
  if (!suggestion) return { error: "That suggestion is no longer here." };
  const { error } = await supabase.from("templates").insert({ team_id: team.id, title, body });
  if (error) return { error: error.message };
  await supabase.from("knowledge_suggestions").delete().eq("id", id);
  revalidatePath("/knowledge");
  revalidatePath("/templates");
  revalidatePath("/inbox");
  return {};
}

export async function skipSuggestion(id: string): Promise<void> {
  const { supabase, role } = await requireTeam();
  if (role !== "owner") return;
  await supabase.from("knowledge_suggestions").delete().eq("id", id);
  revalidatePath("/knowledge");
}

async function postKnowledge(path: string, body: Record<string, string>): Promise<Record<string, unknown> & { error?: string }> {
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
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120000),
    });
  } catch {
    return { error: "Could not reach the API. Is it running on port 4000?" };
  }
  const data = (await response.json().catch(() => null)) as { detail?: unknown } | null;
  if (!response.ok) {
    const detail = data?.detail;
    return { error: typeof detail === "string" ? detail : "The document could not be read." };
  }
  return (data ?? {}) as Record<string, unknown>;
}

function allowedMime(file: File): string | null {
  const mime = file.type.split(";")[0].trim().toLowerCase();
  if (ALLOWED.has(mime)) return mime;
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (lower.endsWith(".txt")) return "text/plain";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return null;
}

function safeFileName(name: string): string {
  const cleaned = name.replace(/[^\w.\- ]+/g, "_").trim().slice(0, 80);
  return cleaned || "document";
}

function dateOrNull(value: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function migrationHint(message: string): string {
  if (/knowledge_documents|schema cache|could not find/i.test(message)) {
    return "Apply the knowledge migration before uploading a document.";
  }
  return message;
}
