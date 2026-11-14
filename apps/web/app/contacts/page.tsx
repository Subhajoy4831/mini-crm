import Link from "next/link";
import { requireTeam } from "@/lib/team";
import { STAGES, isStage, stageLabel, type Member } from "@/lib/contacts";
import { setStage } from "./actions";
import { AutoSubmitSelect, NewContactForm } from "./components";

export const instant = false;

const input =
  "rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";

export default async function ContactsPage(props: PageProps<"/contacts">) {
  const sp = await props.searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const q = one(sp.q).trim();
  const stage = one(sp.stage);
  const assignee = one(sp.assignee);
  const tag = one(sp.tag);

  const { supabase, team } = await requireTeam();

  let query = supabase
    .from("contacts")
    .select("id, name, phone, stage, assignee_id, tags, last_message_at, created_at")
    .eq("team_id", team.id)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(200);

  if (q) {
    // Strip characters that have meaning in PostgREST's or() filter syntax.
    const safe = q.replace(/[,()%*\\]/g, " ").trim();
    const digits = safe.replace(/\D/g, "");
    query = digits
      ? query.or(`name.ilike.%${safe}%,phone.ilike.%${digits}%`)
      : query.ilike("name", `%${safe}%`);
  }
  if (isStage(stage)) query = query.eq("stage", stage);
  if (assignee === "none") query = query.is("assignee_id", null);
  else if (assignee) query = query.eq("assignee_id", assignee);
  if (tag) query = query.contains("tags", [tag]);

  const [{ data: contacts, error }, { data: membersData }] = await Promise.all([
    query,
    supabase.rpc("team_members_with_email", { t: team.id }),
  ]);
  const members = (membersData ?? []) as Member[];
  const emailOf = (id: string | null) => members.find((m) => m.user_id === id)?.email;
  const filtered = Boolean(q || stage || assignee || tag);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Contacts</h1>
        <Link href="/" className="text-sm underline">
          Home
        </Link>
      </header>

      <NewContactForm />

      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search name or phone" className={`${input} flex-1 min-w-48`} />
        <select name="stage" defaultValue={stage} className={input}>
          <option value="">All stages</option>
          {STAGES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select name="assignee" defaultValue={assignee} className={input}>
          <option value="">Anyone</option>
          <option value="none">Unassigned</option>
          {members.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {m.email}
            </option>
          ))}
        </select>
        <input name="tag" defaultValue={tag} placeholder="Tag" className={`${input} w-28`} />
        <button className="rounded border border-zinc-300 px-4 py-2 dark:border-zinc-700">Filter</button>
        {filtered && (
          <Link href="/contacts" className="self-center text-sm underline">
            Clear
          </Link>
        )}
      </form>

      {error && <p className="text-sm text-red-600">{error.message}</p>}

      {contacts?.length ? (
        <div className="overflow-x-auto rounded border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-left text-zinc-500 dark:bg-zinc-900">
              <tr>
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Phone</th>
                <th className="px-3 py-2 font-medium">Stage</th>
                <th className="px-3 py-2 font-medium">Assignee</th>
                <th className="px-3 py-2 font-medium">Tags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {contacts.map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2">
                    <Link href={`/contacts/${c.id}`} className="font-medium hover:underline">
                      {c.name || "Unnamed"}
                    </Link>
                  </td>
                  <td className="px-3 py-2 tabular-nums">+{c.phone}</td>
                  <td className="px-3 py-2">
                    <form action={setStage}>
                      <input type="hidden" name="id" value={c.id} />
                      <AutoSubmitSelect
                        name="stage"
                        defaultValue={c.stage}
                        aria-label={`Stage: ${stageLabel(c.stage)}`}
                        className="rounded border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
                      >
                        {STAGES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </AutoSubmitSelect>
                    </form>
                  </td>
                  <td className="px-3 py-2 text-zinc-600 dark:text-zinc-400">
                    {emailOf(c.assignee_id) ?? "—"}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {(c.tags as string[]).map((t) => (
                        <Link
                          key={t}
                          href={`/contacts?tag=${encodeURIComponent(t)}`}
                          className="rounded bg-zinc-100 px-2 py-0.5 text-xs dark:bg-zinc-800"
                        >
                          {t}
                        </Link>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-zinc-500">
          {filtered ? "No contacts match these filters." : "No contacts yet. Add your first one above."}
        </p>
      )}
    </main>
  );
}
