import Link from "next/link";
import { after } from "next/server";
import { requireTeam } from "@/lib/team";
import { AppShell } from "@/components/app-shell";
import { ContactsIcon, InboxIcon, SearchIcon } from "@/components/icons";
import {
  Avatar,
  cardClass,
  inputClass,
  secondaryButtonClass,
  stagePillClass,
} from "@/components/ui";
import { STAGES, isStage, stageLabel, type Member } from "@/lib/contacts";
import { StageField } from "./stage-field";
import { ImportContacts, NewContactForm } from "./components";
import { PhotoImport } from "./photo-import";
import { sweepOldImports } from "@/lib/sweep-imports";

export const instant = false;

export default async function ContactsPage(props: PageProps<"/contacts">) {
  const sp = await props.searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const q = one(sp.q).trim();
  const stage = one(sp.stage);
  const assignee = one(sp.assignee);
  const tag = one(sp.tag);
  const requested = Number(one(sp.shown));
  const shown = Number.isFinite(requested) ? Math.min(Math.max(Math.floor(requested), 50), 10000) : 50;

  const { supabase, user, team, role } = await requireTeam();
  after(() => sweepOldImports(supabase, team.id));

  let query = supabase
    .from("contacts")
    .select("id, name, phone, stage, assignee_id, tags, last_message_at, created_at", { count: "exact" })
    .eq("team_id", team.id)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(0, shown - 1);

  const membersPromise = supabase.rpc("team_members_with_email", { t: team.id });
  // Strip characters that have meaning in PostgREST's or() filter syntax.
  const safe = q.replace(/[,()%*\\]/g, " ").trim();

  if (q && safe) {
    const [extra] = await Promise.all([matchingContactIds(supabase, team.id, safe), membersPromise]);
    const digits = safe.replace(/\D/g, "");
    const idFilter = extra.length ? `,id.in.(${extra.join(",")})` : "";
    query = digits
      ? query.or(`name.ilike.%${safe}%,phone.ilike.%${digits}%${idFilter}`)
      : query.or(`name.ilike.%${safe}%${idFilter}`);
  }
  if (isStage(stage)) query = query.eq("stage", stage);
  if (assignee === "none") query = query.is("assignee_id", null);
  else if (assignee) query = query.eq("assignee_id", assignee);
  if (tag) query = query.contains("tags", [tag]);

  const [{ data: contacts, error, count }, { data: membersData }] = await Promise.all([query, membersPromise]);
  const members = (membersData ?? []) as Member[];
  const emailOf = (id: string | null) => members.find((m) => m.user_id === id)?.email;
  const filtered = Boolean(q || stage || assignee || tag);
  const total = count ?? contacts?.length ?? 0;
  const moreHref = contactsHref({ q, stage, assignee, tag, shown: shown + 50 });

  return (
    <AppShell teamName={team.name} email={user.email ?? ""} role={role}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Contacts
            </h1>
            <span className="rounded-full bg-zinc-200/70 px-2.5 py-0.5 text-xs font-medium tabular-nums text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {total} {total === 1 ? "contact" : "contacts"}
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-500">
            Track leads across stages, assign owners, and jump straight into WhatsApp threads.
          </p>
        </div>
      </div>

      {/* Add contact card */}
      <section className={`${cardClass} p-4`}>
        <h2 className="mb-2.5 text-xs font-semibold tracking-wide text-zinc-500 uppercase">
          Add a new contact
        </h2>
        <NewContactForm />
        <div className="mt-3">
          <ImportContacts />
          <PhotoImport members={members} />
        </div>
      </section>

      {/* Filters toolbar */}
      <form className={`${cardClass} flex flex-wrap items-center gap-2.5 p-3.5`}>
        <div className="relative min-w-48 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            name="q"
            defaultValue={q}
            placeholder="Search name or phone…"
            className={`${inputClass} w-full pl-9`}
          />
        </div>
        <select name="stage" defaultValue={stage} className={inputClass}>
          <option value="">All stages</option>
          {STAGES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select name="assignee" defaultValue={assignee} className={inputClass}>
          <option value="">Anyone</option>
          <option value="none">Unassigned</option>
          {members.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {m.email}
            </option>
          ))}
        </select>
        <input name="tag" defaultValue={tag} placeholder="Tag" className={`${inputClass} w-32`} />
        <button className={secondaryButtonClass}>Filter</button>
        {filtered && (
          <Link
            href="/contacts"
            className="px-2 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
          >
            Clear
          </Link>
        )}
      </form>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error.message}
        </p>
      )}

      {contacts?.length ? (
        <div className={`${cardClass} overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead className="border-b border-zinc-200/80 bg-zinc-50/80 text-left text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:border-zinc-800 dark:bg-zinc-900/50">
              <tr>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Assignee</th>
                <th className="px-4 py-3">Tags</th>
                <th className="px-4 py-3 text-right">Chat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {contacts.map((c) => {
                const displayName = c.name || "Unnamed";
                const assigneeEmail = emailOf(c.assignee_id);
                return (
                  <tr
                    key={c.id}
                    className="transition hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40"
                  >
                    <td className="px-4 py-3">
                      <Link href={`/contacts/${c.id}`} className="group flex items-center gap-3">
                        <Avatar label={c.name || `+${c.phone}`} size="sm" />
                        <span className="font-medium text-zinc-900 group-hover:text-emerald-700 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                          {displayName}
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-zinc-600 dark:text-zinc-400">
                      +{c.phone}
                    </td>
                    <td className="px-4 py-3">
                      <StageField
                        contactId={c.id}
                        stage={c.stage}
                        ariaLabel={`Stage: ${stageLabel(c.stage)}`}
                        className={`rounded-full border px-2.5 py-1 text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-emerald-500/20 ${stagePillClass(c.stage)}`}
                      />
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                      {assigneeEmail ? (
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          {assigneeEmail}
                        </span>
                      ) : (
                        <span className="text-xs text-zinc-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {(c.tags as string[]).map((t) => (
                          <Link
                            key={t}
                            href={`/contacts?tag=${encodeURIComponent(t)}`}
                            className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300 dark:hover:border-emerald-800 dark:hover:text-emerald-300"
                          >
                            #{t}
                          </Link>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/inbox/${c.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300"
                      >
                        <InboxIcon className="h-3.5 w-3.5" />
                        Chat
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {contacts.length < total && (
            <div className="border-t border-zinc-100 px-4 py-3 text-center dark:border-zinc-800">
              <Link href={moreHref} className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400">
                Load more
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className={`${cardClass} flex flex-col items-center justify-center gap-2 py-12 text-center`}>
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
            <ContactsIcon className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            {filtered ? "No contacts match these filters" : "No contacts yet"}
          </p>
          <p className="text-xs text-zinc-500">
            {filtered
              ? "Try clearing one of the filters above."
              : "Add your first contact above, or receive a WhatsApp message to create one automatically."}
          </p>
        </div>
      )}
    </AppShell>
  );
}

async function matchingContactIds(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
  safe: string,
): Promise<string[]> {
  const pattern = `%${safe}%`;
  const [notes, details] = await Promise.all([
    supabase.from("notes").select("contact_id").eq("team_id", teamId).ilike("body", pattern).limit(100),
    supabase.from("contact_details").select("contact_id").eq("team_id", teamId).or(`label.ilike.${pattern},value.ilike.${pattern}`).limit(100),
  ]);
  const ids = new Set<string>();
  if (!notes.error) for (const row of notes.data ?? []) ids.add(String(row.contact_id));
  if (!details.error) for (const row of details.data ?? []) ids.add(String(row.contact_id));
  return [...ids];
}

function contactsHref(args: { q: string; stage: string; assignee: string; tag: string; shown: number }) {
  const params = new URLSearchParams();
  if (args.q) params.set("q", args.q);
  if (isStage(args.stage)) params.set("stage", args.stage);
  if (args.assignee) params.set("assignee", args.assignee);
  if (args.tag) params.set("tag", args.tag);
  if (args.shown > 50) params.set("shown", String(args.shown));
  const query = params.toString();
  return query ? `/contacts?${query}` : "/contacts";
}
