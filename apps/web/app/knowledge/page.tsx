import { after } from "next/server";
import { sweepOldImports } from "@/lib/sweep-imports";
import { requireTeam } from "@/lib/team";
import { AppShell } from "@/components/app-shell";
import { cardClass } from "@/components/ui";
import { deleteKnowledge } from "./actions";
import { AskBox } from "./ask-box";
import { SuggestionList, type SuggestionItem } from "./suggestions";
import { UploadForm } from "./upload-form";

export const instant = false;

type DocumentRow = {
  id: string;
  name: string;
  mime: string;
  page_count: number;
  status: "reading" | "ready" | "failed";
  error: string | null;
  valid_until: string | null;
  uploaded_by: string | null;
  version_of: string | null;
  is_current: boolean;
  created_at: string;
};

const STATUS_LABEL = { reading: "Reading…", ready: "Ready", failed: "Couldn't read" } as const;

export default async function KnowledgePage() {
  const { supabase, user, team, role } = await requireTeam();
  after(() => sweepOldImports(supabase, team.id));
  const isOwner = role === "owner";
  const today = new Date().toISOString().slice(0, 10);
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const loaded = await loadKnowledge(supabase, team.id, weekAgo.toISOString());
  const gaps = loaded.ok ? groupGaps(loaded.gaps) : [];

  const current = loaded.documents.filter((document) => document.is_current);
  const older = loaded.documents.filter((document) => !document.is_current);

  return (
    <AppShell teamName={team.name} email={user.email ?? ""} role={role}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">Knowledge</h1>
        <p className="mt-1 max-w-2xl text-sm text-zinc-500">
          Price lists, brochures, policies, and timings. A draft can quote them. Nothing here is sent until you send a reply.
        </p>
      </div>

      {!loaded.ok && (
        <p className={`${cardClass} p-5 text-sm text-zinc-600 dark:text-zinc-300`}>
          Apply the knowledge migration before this page can store documents.
        </p>
      )}

      {loaded.ok && (
        <>
          <section className={`${cardClass} p-5`}>
            <AskBox />
          </section>

          {isOwner && gaps.length > 0 && (
            <section className={`${cardClass} p-5`}>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Asked this week, not in your documents</h2>
              <ul className="mt-3 flex flex-col gap-1 text-sm text-zinc-600 dark:text-zinc-300">
                {gaps.map((gap) => (
                  <li key={gap.topic}>
                    {gap.topic} asked {gap.count} {gap.count === 1 ? "time" : "times"}, not in your documents
                  </li>
                ))}
              </ul>
            </section>
          )}

          {isOwner && (
            <section className={`${cardClass} max-w-xl p-5`}>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Add a document</h2>
              <p className="mt-1 mb-3 text-sm text-zinc-500">{current.length} of 50. Quick replies are included when someone asks or drafts.</p>
              <UploadForm />
            </section>
          )}

          {isOwner && loaded.suggestions.length > 0 && <SuggestionList items={loaded.suggestions} />}

          <ul className="flex flex-col gap-3">
            {current.map((document) => {
              const history = versionsBefore(document, older);
              const expired = Boolean(document.valid_until && document.valid_until < today);
              const uploader = document.uploaded_by ? (loaded.emails.get(document.uploaded_by) ?? "Former member") : "Former member";
              return (
                <li key={document.id} className={`${cardClass} p-5`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{document.name}</h2>
                      <p className="mt-1 text-xs text-zinc-500">
                        {uploader} · {new Date(document.created_at).toLocaleString()} · {document.page_count}{" "}
                        {document.page_count === 1 ? "page" : "pages"} · {STATUS_LABEL[document.status]}
                        {document.valid_until ? ` · valid until ${formatDay(document.valid_until)}` : ""}
                      </p>
                      {document.status === "failed" && document.error && (
                        <p className="mt-1 text-xs text-red-600 dark:text-red-400">{document.error}</p>
                      )}
                      {expired && (
                        <p className="mt-2 text-sm font-medium text-amber-800 dark:text-amber-300">
                          {document.name} expired on {formatDay(document.valid_until ?? "")}. Upload the new one?
                        </p>
                      )}
                    </div>
                    {isOwner && (
                      <form action={deleteKnowledge}>
                        <input type="hidden" name="id" value={document.id} />
                        <button className="text-xs font-medium text-red-600 hover:underline dark:text-red-400">Remove</button>
                      </form>
                    )}
                  </div>
                  {isOwner && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-medium text-zinc-500">Replace this document</summary>
                      <div className="mt-3 max-w-xl">
                        <UploadForm replaceId={document.id} label="The new file becomes the one answers use. This version stays in the history." />
                      </div>
                    </details>
                  )}
                  {history.length > 0 && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-medium text-zinc-500">Earlier versions</summary>
                      <ul className="mt-2 flex flex-col gap-1 text-xs text-zinc-500">
                        {history.map((version) => (
                          <li key={version.id}>
                            {version.name} · {new Date(version.created_at).toLocaleString()} · {STATUS_LABEL[version.status]}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              );
            })}
            {current.length === 0 && (
              <li className="text-sm text-zinc-500">No documents yet. A price list, brochure, or policy can be added by the owner.</li>
            )}
          </ul>
        </>
      )}
    </AppShell>
  );
}

function versionsBefore(document: DocumentRow, older: DocumentRow[]): DocumentRow[] {
  const byId = new Map(older.map((item) => [item.id, item]));
  const chain: DocumentRow[] = [];
  const seen = new Set<string>();
  let cursor = document.version_of;
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const previous = byId.get(cursor);
    if (!previous) break;
    chain.push(previous);
    cursor = previous.version_of;
  }
  return chain;
}

async function loadKnowledge(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
  since: string,
): Promise<{ ok: boolean; documents: DocumentRow[]; suggestions: SuggestionItem[]; gaps: { topic: string; created_at: string }[]; emails: Map<string, string> }> {
  const [documents, suggestions, gaps, members] = await Promise.all([
    supabase
      .from("knowledge_documents")
      .select("id, name, mime, page_count, status, error, valid_until, uploaded_by, version_of, is_current, created_at")
      .eq("team_id", teamId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("knowledge_suggestions")
      .select("id, question, answer, page, quote, document_id")
      .eq("team_id", teamId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("knowledge_gaps")
      .select("topic, created_at")
      .eq("team_id", teamId)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.rpc("team_members_with_email", { t: teamId }),
  ]);
  if (documents.error) return { ok: false, documents: [], suggestions: [], gaps: [], emails: new Map() };

  const rows = (documents.data ?? []) as DocumentRow[];
  const currentIds = new Set(rows.filter((document) => document.is_current).map((document) => document.id));
  const names = new Map(rows.map((document) => [document.id, document.name]));
  const emails = new Map<string, string>();
  for (const member of (members.data ?? []) as { user_id: string; email: string }[]) {
    emails.set(member.user_id, member.email);
  }
  const suggestionItems: SuggestionItem[] = ((suggestions.data ?? []) as {
    id: string;
    question: string;
    answer: string;
    page: number;
    quote: string;
    document_id: string;
  }[])
    .filter((item) => currentIds.has(item.document_id))
    .map((item) => ({
      id: item.id,
      question: item.question,
      answer: item.answer,
      page: item.page,
      quote: item.quote,
      documentName: names.get(item.document_id) ?? "Document",
    }));

  return {
    ok: true,
    documents: rows,
    suggestions: suggestionItems,
    gaps: (gaps.data ?? []) as { topic: string; created_at: string }[],
    emails,
  };
}

function groupGaps(gaps: { topic: string }[]): { topic: string; count: number }[] {
  const counts = new Map<string, { topic: string; count: number }>();
  for (const gap of gaps) {
    const key = gap.topic.toLowerCase();
    const existing = counts.get(key);
    if (existing) existing.count += 1;
    else counts.set(key, { topic: gap.topic, count: 1 });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 8);
}

function formatDay(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}
