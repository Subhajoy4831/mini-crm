import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeam } from "@/lib/team";
import { AppShell } from "@/components/app-shell";
import { ArrowLeftIcon, CheckIcon, InboxIcon, NoteIcon } from "@/components/icons";
import {
  Avatar,
  cardClass,
  inputClass,
  primaryButtonClass,
  StageBadge,
} from "@/components/ui";
import { type Member } from "@/lib/contacts";
import { historySentence, type ContactEvent } from "@/lib/history";
import { completeReminder } from "@/app/reminders/actions";
import { ReminderForm } from "@/app/reminders/form";
import {
  addNote,
  addTag,
  deleteContact,
  deleteNote,
  removeTag,
  setAssignee,
} from "../actions";
import { AutoSubmitSelect, DetailsForm } from "../components";
import { StageField } from "../stage-field";

export const instant = false;

export default async function ContactPage(props: PageProps<"/contacts/[id]">) {
  const { id } = await props.params;
  const { supabase, user, team, role } = await requireTeam();

  const [{ data: contact }, { data: notes }, detailResult, { data: reminders }, { data: membersData }, eventResult] = await Promise.all([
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
    supabase
      .from("contact_details")
      .select("id, label, value, file_name, page, quote")
      .eq("contact_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("reminders")
      .select("id, due_at, note")
      .eq("contact_id", id)
      .is("done_at", null)
      .order("due_at"),
    supabase.rpc("team_members_with_email", { t: team.id }),
    supabase
      .from("contact_events")
      .select("id, actor_id, kind, source, stage, assignee_id, tag, reason, reason_note, created_at")
      .eq("contact_id", id)
      .order("created_at", { ascending: true }),
  ]);

  if (!contact) notFound();
  const members = (membersData ?? []) as Member[];
  const emailOf = (uid: string | null) => members.find((m) => m.user_id === uid)?.email ?? "Former member";
  const events = eventResult.error ? [] : ((eventResult.data ?? []) as ContactEvent[]);
  const details = detailResult.error ? [] : (detailResult.data ?? []);
  const displayName = contact.name || `+${contact.phone}`;
  const now = new Date().getTime();

  return (
    <AppShell teamName={team.name} email={user.email ?? ""} role={role}>
      <div className="flex flex-col gap-3">
        <Link
          href="/contacts"
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-zinc-500 transition hover:text-zinc-900 dark:hover:text-zinc-200"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          Back to contacts
        </Link>

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Avatar label={displayName} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                  {displayName}
                </h1>
                <StageBadge stage={contact.stage} />
              </div>
              <p className="mt-0.5 text-sm tabular-nums text-zinc-500">+{contact.phone}</p>
            </div>
          </div>

          <Link href={`/inbox/${contact.id}`} className={primaryButtonClass}>
            <InboxIcon className="h-4 w-4" />
            Open conversation
          </Link>
        </header>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        {/* Main left column */}
        <div className="flex flex-col gap-6">
          <section className={`${cardClass} p-5`}>
            <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Contact details
            </h2>
            <DetailsForm id={contact.id} name={contact.name ?? ""} phone={contact.phone} />
          </section>

          <section className={`${cardClass} flex flex-col gap-4 p-5`}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Follow-ups</h2>
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                {reminders?.length ?? 0} open
              </span>
            </div>

            {reminders?.length ? (
              <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200/80 dark:divide-zinc-800/80 dark:border-zinc-800">
                {reminders.map((reminder) => {
                  const overdue = new Date(reminder.due_at).getTime() < now;
                  return (
                    <li key={reminder.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {new Date(reminder.due_at).toLocaleString([], {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          {overdue && (
                            <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 ring-1 ring-red-200/80 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-900">
                              Overdue
                            </span>
                          )}
                        </div>
                        {reminder.note && <p className="mt-0.5 text-xs text-zinc-500">{reminder.note}</p>}
                      </div>
                      <form action={completeReminder} className="shrink-0">
                        <input type="hidden" name="id" value={reminder.id} />
                        <input type="hidden" name="contact_id" value={contact.id} />
                        <button className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300">
                          <CheckIcon className="h-3.5 w-3.5" />
                          Done
                        </button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-zinc-500">No open follow-ups scheduled.</p>
            )}

            <div className="border-t border-zinc-100 pt-4 dark:border-zinc-800/80">
              <ReminderForm contactId={contact.id} members={members} currentUserId={user.id} />
            </div>
          </section>

          <section className={`${cardClass} p-5`}>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Details</h2>
            {details.length ? (
              <dl className="mt-3 flex flex-col gap-2">
                {details.map((detail) => (
                  <div key={detail.id}>
                    <dt className="text-xs font-medium text-zinc-500">{detail.label}</dt>
                    <dd className="text-sm text-zinc-800 dark:text-zinc-200">
                      {detail.value}
                      <span className="mt-0.5 block text-xs text-zinc-500">
                        {detail.file_name}
                        {detail.page ? ` · p.${detail.page}` : ""}
                        {detail.quote ? ` · ${detail.quote}` : ""}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-2 text-sm text-zinc-500">No details saved from a document yet.</p>
            )}
          </section>

          <section className={`${cardClass} flex flex-col gap-4 p-5`}>
            <div className="flex items-center gap-2">
              <NoteIcon className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Internal notes</h2>
            </div>

            <form action={addNote} className="flex flex-col gap-2.5">
              <input type="hidden" name="id" value={contact.id} />
              <textarea
                name="body"
                rows={3}
                required
                placeholder="Write a private note for your team…"
                className={inputClass}
              />
              <button className={`${primaryButtonClass} self-start`}>Add note</button>
            </form>

            {notes?.length ? (
              <ul className="flex flex-col gap-3">
                {notes.map((n) => (
                  <li
                    key={n.id}
                    className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/30"
                  >
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-900 dark:text-zinc-100">
                      {n.body}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs text-zinc-500">
                      <span>
                        {emailOf(n.author_id)} · {new Date(n.created_at).toLocaleString()}
                      </span>
                      {n.author_id === user.id && (
                        <form action={deleteNote}>
                          <input type="hidden" name="id" value={contact.id} />
                          <input type="hidden" name="note_id" value={n.id} />
                          <button className="font-medium text-red-600 hover:underline dark:text-red-400">
                            Delete
                          </button>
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

          <section className={`${cardClass} p-5`}>
            <details open>
              <summary className="cursor-pointer text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                History
              </summary>
              {events.length ? (
                <ul className="mt-3 flex flex-col gap-2">
                  {events.map((event) => (
                    <li key={event.id} className="text-sm text-zinc-500">
                      {historySentence(
                        event,
                        emailOf(event.actor_id),
                        event.assignee_id ? emailOf(event.assignee_id) : null,
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-zinc-500">No changes recorded yet.</p>
              )}
            </details>
          </section>
        </div>

        {/* Right sidebar column */}
        <div className="flex flex-col gap-5">
          <section className={`${cardClass} flex flex-col gap-4 p-5`}>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Pipeline & Owner</h2>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="stage" className="text-xs font-medium text-zinc-500">
                Lead stage
              </label>
              <StageField id="stage" contactId={contact.id} stage={contact.stage} className={inputClass} />
            </div>

            <form action={setAssignee} className="flex flex-col gap-1.5">
              <label htmlFor="assignee" className="text-xs font-medium text-zinc-500">
                Assigned to
              </label>
              <input type="hidden" name="id" value={contact.id} />
              <AutoSubmitSelect
                id="assignee"
                name="assignee_id"
                defaultValue={contact.assignee_id ?? ""}
                className={inputClass}
              >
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

          <section className={`${cardClass} flex flex-col gap-3 p-5`}>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Tags</h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {(contact.tags as string[]).length ? (
                (contact.tags as string[]).map((t) => (
                  <form
                    key={t}
                    action={removeTag}
                    className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 py-0.5 pr-1.5 pl-2.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <input type="hidden" name="id" value={contact.id} />
                    <input type="hidden" name="tag" value={t} />
                    <span>#{t}</span>
                    <button
                      aria-label={`Remove tag ${t}`}
                      className="flex h-4 w-4 items-center justify-center rounded-full text-zinc-400 transition hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-950 dark:hover:text-red-400"
                    >
                      ×
                    </button>
                  </form>
                ))
              ) : (
                <p className="text-xs text-zinc-500">No tags added.</p>
              )}
            </div>
            <form action={addTag} className="flex gap-2">
              <input type="hidden" name="id" value={contact.id} />
              <input name="tag" placeholder="Add tag and press Enter" className={`${inputClass} w-full`} />
            </form>
          </section>

          <section className="rounded-xl border border-red-200/80 bg-red-50/40 p-5 dark:border-red-900/50 dark:bg-red-950/20">
            <h2 className="text-sm font-semibold text-red-700 dark:text-red-400">Danger zone</h2>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Permanently deletes this contact along with their notes, reminders, and messages.
            </p>
            <form action={deleteContact} className="mt-3">
              <input type="hidden" name="id" value={contact.id} />
              <button className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-600 hover:text-white dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-400 dark:hover:bg-red-600 dark:hover:text-white">
                Delete contact
              </button>
            </form>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
