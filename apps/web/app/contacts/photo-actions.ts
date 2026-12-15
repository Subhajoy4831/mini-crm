"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isStage, normalizeTag, type Stage } from "@/lib/contacts";
import { recordImported } from "@/lib/contact-change";
import { readPhone } from "@/lib/import-phone";
import { requireTeam } from "@/lib/team";

export type StagedRow = {
  key: string;
  name: string;
  phone: string;
  asked: string;
  date: string;
  quote: string;
  source: string;
  unsure: string[];
  assumed: boolean;
  duplicate: boolean;
};

export type StagedImport = {
  batchId: string;
  source: "register" | "cards" | "sheet" | "whatsapp";
  rows: StagedRow[];
  chat?: string;
  summary?: string;
  taken?: string[];
  error?: string;
};

const SOURCE_TAG = {
  register: "import-register",
  cards: "import-cards",
  sheet: "import-sheet",
  whatsapp: "import-whatsapp",
} as const;

const MAX_BYTES = 10 * 1024 * 1024;

export async function stagePhotoImport(_prev: StagedImport | undefined, formData: FormData): Promise<StagedImport> {
  const { supabase, team } = await requireTeam();
  const files = formData.getAll("files").filter((item): item is File => item instanceof File && item.size > 0);
  if (files.length === 0) return empty("Choose a photo or a file.");
  const images = files.every((file) => isImage(file));
  if (!images && files.length !== 1) return empty("Upload up to 20 photos, or one file.");
  if (images && files.length > 20) return empty("Upload up to 20 photos at a time.");
  if (files.some((file) => file.size > MAX_BYTES)) return empty("Each file must be 10 MB or smaller.");
  if (!images && !isSingleFile(files[0])) return empty("Use photos, a PDF, a spreadsheet, or a WhatsApp chat export.");

  const batchId = `${Date.now()}-${crypto.randomUUID()}`;
  const paths: string[] = [];
  for (const file of files) {
    const path = `${team.id}/${batchId}/${safeName(file.name)}`;
    const uploaded = await supabase.storage.from("imports").upload(path, file, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });
    if (uploaded.error) {
      await removeBatch(supabase, team.id, batchId, paths);
      return empty(uploaded.error.message);
    }
    paths.push(path);
  }

  const data = await postImport(paths);
  if (data.error || !Array.isArray(data.rows)) {
    await removeBatch(supabase, team.id, batchId, paths);
    return empty(data.error ?? "Nothing could be read from that file.");
  }
  const source = data.source === "cards" || data.source === "sheet" || data.source === "whatsapp" ? data.source : "register";
  const phones = await loadPhones(supabase, team.id);
  return {
    batchId,
    source,
    rows: prepareRows(data.rows, phones),
    chat: typeof data.chat === "string" ? data.chat : undefined,
    summary: typeof data.summary === "string" ? data.summary : undefined,
    taken: [...phones],
  };
}

export async function commitPhotoImport(payload: {
  batchId: string;
  source: StagedImport["source"];
  rows: StagedRow[];
  stage: Stage;
  tag: string;
  assigneeId: string;
  chat?: string;
  summary?: string;
}): Promise<{ error?: string; added?: number }> {
  const { supabase, user, team } = await requireTeam();
  if (!/^\d+-[\w-]+$/.test(payload.batchId)) {
    return { error: "That import is no longer available." };
  }
  if (!isStage(payload.stage)) return { error: "Choose a stage." };
  const extraTag = payload.tag.trim() ? normalizeTag(payload.tag) : null;
  if (payload.tag.trim() && !extraTag) return { error: "That tag is empty." };
  const assignee = payload.assigneeId.trim();
  if (assignee) {
    const { data: member } = await supabase
      .from("team_members")
      .select("user_id")
      .eq("team_id", team.id)
      .eq("user_id", assignee)
      .maybeSingle();
    if (!member) return { error: "Choose someone on this team." };
  }

  const existing = await loadPhones(supabase, team.id);
  const seen = new Set<string>();
  const ready: StagedRow[] = [];
  for (const row of payload.rows) {
    const phone = readPhone(row.phone);
    if (!phone.digits || seen.has(phone.digits) || existing.has(phone.digits)) continue;
    seen.add(phone.digits);
    ready.push({ ...row, phone: phone.digits });
  }
  if (ready.length === 0) return { error: "No new contacts with a usable phone number." };

  const sourceTag = SOURCE_TAG[payload.source];
  const ids: string[] = [];
  for (const row of ready) {
    const tags = [sourceTag, extraTag].filter((tag): tag is string => Boolean(tag));
    const inserted = await supabase
      .from("contacts")
      .insert({
        team_id: team.id,
        phone: row.phone,
        name: row.name.trim() || null,
        stage: payload.stage,
        assignee_id: assignee || null,
        tags,
      })
      .select("id")
      .single();
    if (inserted.error) {
      if (inserted.error.code === "23505") continue;
      return { error: inserted.error.message, added: ids.length };
    }
    ids.push(inserted.data.id);
    if (payload.source === "whatsapp") {
      const notes = [payload.summary, payload.chat].filter((note): note is string => Boolean(note && note.trim()));
      for (const body of notes) {
        await supabase.from("notes").insert({
          team_id: team.id,
          contact_id: inserted.data.id,
          author_id: user.id,
          body: body.slice(0, 50000),
        });
      }
    } else if (row.asked.trim()) {
      await supabase.from("notes").insert({
        team_id: team.id,
        contact_id: inserted.data.id,
        author_id: user.id,
        body: row.asked.trim().slice(0, 2000),
      });
    }
  }
  for (let index = 0; index < ids.length; index += 100) {
    await recordImported(supabase, ids.slice(index, index + 100));
  }
  await removeBatch(supabase, team.id, payload.batchId);
  revalidatePath("/");
  revalidatePath("/inbox");
  revalidatePath("/contacts");
  return { added: ids.length };
}

export async function discardPhotoImport(batchId: string): Promise<void> {
  const { supabase, team } = await requireTeam();
  if (!/^\d+-[\w-]+$/.test(batchId)) return;
  await removeBatch(supabase, team.id, batchId);
}

async function postImport(paths: string[]): Promise<Record<string, unknown> & { error?: string }> {
  const { supabase } = await requireTeam();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) redirect("/login");
  const apiUrl = process.env.API_URL;
  if (!apiUrl) return { error: "API_URL is not set for the web app." };
  try {
    const response = await fetch(`${apiUrl.replace(/\/$/, "")}/imports/read`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ paths }),
      signal: AbortSignal.timeout(300000),
    });
    const data = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    if (!response.ok) {
      const detail = data?.detail;
      return { error: typeof detail === "string" ? detail : "That file could not be read." };
    }
    return (data ?? {}) as Record<string, unknown>;
  } catch {
    return { error: "Could not reach the API. Is it running on port 4000?" };
  }
}

function prepareRows(raw: unknown[], existing: Set<string>): StagedRow[] {
  const seen = new Set<string>();
  const rows: StagedRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const phoneRaw = typeof row.phone === "string" ? row.phone : "";
    const phone = readPhone(phoneRaw);
    const duplicate = Boolean(phone.digits && (existing.has(phone.digits) || seen.has(phone.digits)));
    if (phone.digits) seen.add(phone.digits);
    const unsure = Array.isArray(row.unsure) ? row.unsure.filter((field): field is string => typeof field === "string") : [];
    rows.push({
      key: crypto.randomUUID(),
      name: typeof row.name === "string" ? row.name : "",
      phone: phone.digits ?? phoneRaw,
      asked: typeof row.asked === "string" ? row.asked : "",
      date: typeof row.date === "string" ? row.date : "",
      quote: typeof row.quote === "string" ? row.quote : "",
      source: typeof row.source === "string" ? row.source : "",
      unsure: phone.blocked ? Array.from(new Set([...unsure, "phone"])) : unsure,
      assumed: phone.assumed,
      duplicate,
    });
  }
  return rows;
}

async function loadPhones(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
): Promise<Set<string>> {
  const phones = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from("contacts").select("phone").eq("team_id", teamId).range(from, from + 999);
    for (const row of data ?? []) phones.add(String(row.phone));
    if (!data || data.length < 1000) break;
  }
  return phones;
}

async function removeBatch(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
  batchId: string,
  known: string[] = [],
): Promise<void> {
  const folder = `${teamId}/${batchId}`;
  const listed = await supabase.storage.from("imports").list(folder, { limit: 30 });
  const paths = (listed.data ?? []).map((file) => `${folder}/${file.name}`);
  const all = Array.from(new Set([...known, ...paths]));
  if (all.length) await supabase.storage.from("imports").remove(all);
}

function empty(error: string): StagedImport {
  return { batchId: "", source: "register", rows: [], error };
}

function isImage(file: File): boolean {
  return file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(file.name);
}

function isSingleFile(file: File): boolean {
  return /\.(pdf|csv|xlsx|txt|zip)$/i.test(file.name);
}

function safeName(name: string): string {
  const cleaned = name.replace(/[^\w.\- ]+/g, "_").trim().slice(0, 80);
  return cleaned || "file";
}
