import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeam } from "@/lib/team";
import { STAGES, type Member } from "@/lib/contacts";
import {
  addNote,
  addTag,
  deleteContact,
  deleteNote,
  removeTag,
  setAssignee,
  setStage,
} from "../actions";
import { AutoSubmitSelect, DetailsForm } from "../components";

export const instant = false;

const input =
  "rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";

export default async function ContactPage(props: PageProps<"/contacts/[id]">) {
  const { id } = await props.params;
  const { supabase, user, team } = await requireTeam();

  const [{ data: contact }, { data: notes }, { data: membersData }] = await Promise.all([
    supabase
      .from("contacts")
      .select("id, name, phone, stage, assignee_id, tags, created_at")
      .eq("id", id)
      .eq("team_id", team.id)
      .maybeSingle(),
    supabase
      .from("notes")
      .select("id, body, author_id, created_at")
      .eq("contact_id", id)
      .order("created_at", { ascending: false }),
    supabase.rpc("team_members_with_email", { t: team.id }),
  ]);

  if (!contact) notFound();
  const members = (membersData ?? []) as Member[];
  const emailOf = (uid: string | null) => members.find((m) => m.user_id === uid)?.email ?? "Former member";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-8 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{contact.name || `+${contact.phone}`}</h1>
        <Link href="/contacts" className="text-sm underline">
          All contacts
        </Link>
      </header>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Details</h2>
        <DetailsForm id={contact.id} name={contact.name ?? ""} phone={contact.phone} />
      </section>

      <section className="flex flex-wrap gap-6">
        <form action={setStage} className="flex flex-col gap-1">
          <label htmlFor="stage" className="text-sm font-medium">
            Stage
          </label>
          <input type="hidden" name="id" value={contact.id} />
          <AutoSubmitSelect id="stage" name="stage" defaultValue={contact.stage}>
            {STAGES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </AutoSubmitSelect>
        </form>

        <form action={setAssignee} className="flex flex-col gap-1">
          <label htmlFor="assignee" className="text-sm font-medium">
            Assignee
          </label>
          <input type="hidden" name="id" value={contact.id} />
          <AutoSubmitSelect id="assignee" name="assignee_id" defaultValue={contact.assignee_id ?? ""}>
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.email}
                {m.user_id === user.id ? " (you)" : ""}
              </option>
            ))}
          </AutoSubmitSelect>
        </form>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Tags</h2>
        <div className="flex flex-wrap items-center gap-2">
          {(contact.tags as string[]).map((t) => (
            <form key={t} action={removeTag} className="flex items-center gap-1 rounded bg-zinc-100 px-2 py-1 text-sm dark:bg-zinc-800">
              <input type="hidden" name="id" value={contact.id} />
              <input type="hidden" name="tag" value={t} />
              <span>{t}</span>
              <button aria-label={`Remove tag ${t}`} className="text-zinc-500 hover:text-red-600">
                ×
              </button>
            </form>
          ))}
          <form action={addTag} className="flex gap-2">
            <input type="hidden" name="id" value={contact.id} />
            <input name="tag" placeholder="Add tag" className={`${input} w-32 py-1`} />
          </form>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Notes</h2>
        <form action={addNote} className="flex flex-col gap-2">
          <input type="hidden" name="id" value={contact.id} />
          <textarea name="body" rows={3} required placeholder="Write a note" className={input} />
          <button className="self-start rounded bg-black px-4 py-2 text-white dark:bg-white dark:text-black">
            Add note
          </button>
        </form>
        {notes?.length ? (
          <ul className="flex flex-col gap-3">
            {notes.map((n) => (
              <li key={n.id} className="rounded border border-zinc-200 p-3 dark:border-zinc-800">
                <p className="whitespace-pre-wrap">{n.body}</p>
                <div className="mt-2 flex items-center justify-between text-xs text-zinc-500">
                  <span>
                    {emailOf(n.author_id)} · {new Date(n.created_at).toLocaleString()}
                  </span>
                  {n.author_id === user.id && (
                    <form action={deleteNote}>
                      <input type="hidden" name="id" value={contact.id} />
                      <input type="hidden" name="note_id" value={n.id} />
                      <button className="hover:text-red-600">Delete</button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-500">No notes yet.</p>
        )}
      </section>

      <section className="border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <form action={deleteContact}>
          <input type="hidden" name="id" value={contact.id} />
          <button className="text-sm text-red-600 hover:underline">Delete contact</button>
        </form>
      </section>
    </main>
  );
}
