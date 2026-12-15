import Link from "next/link";
import { Suspense } from "react";
import { requireTeam } from "@/lib/team";
import { AppShell } from "@/components/app-shell";
import { CheckIcon, ClockIcon, ContactsIcon, InboxIcon } from "@/components/icons";
import { Avatar, cardClass, primaryButtonClass, secondaryButtonClass, StageBadge } from "@/components/ui";
import { replyWindow } from "@/lib/reply-window";
import { DayAgent } from "./day-agent";
import { completeReminder } from "./reminders/actions";

export const instant = false;

const STALE_MS = 3 * 24 * 60 * 60 * 1000;

type ContactRow = {
  id: string;
  name: string | null;
  phone: string;
  stage: string;
  assignee_id: string | null;
  last_message_at: string | null;
  created_at: string;
  last_inbound_at: string | null;
  last_message_direction: "inbound" | "outbound" | null;
  windowKnown: boolean;
};

type MessageRow = {
  contact_id: string;
  direction: "inbound" | "outbound";
  created_at: string;
};

type ReminderRow = {
  id: string;
  contact_id: string;
  due_at: string;
  note: string | null;
};

export default async function Home() {
  const { supabase, user, team, role } = await requireTeam();
  const now = new Date().getTime();
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  const [{ data: contactData, previewKnown }, { data: reminderData }] = await Promise.all([
    loadHomeContacts(supabase, team.id),
    supabase
      .from("reminders")
      .select("id, contact_id, due_at, note")
      .eq("team_id", team.id)
      .is("done_at", null)
      .lte("due_at", endOfToday.toISOString())
      .order("due_at")
      .limit(20),
  ]);

  const contacts = contactData;
  const byId = new Map(contacts.map((contact) => [contact.id, contact]));
  const latest = previewKnown ? null : await loadLatestDirections(supabase, team.id);

  const label = (contact: ContactRow | undefined, fallbackId?: string) =>
    contact?.name || (contact ? `+${contact.phone}` : fallbackId ?? "Contact");

  const allUnassigned = contacts
    .filter((contact) => contact.stage === "new" && !contact.assignee_id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const allWaiting = previewKnown
    ? contacts
        .filter((contact) => contact.last_message_direction === "inbound")
        .map((contact) => ({ contact, at: contact.last_message_at ?? contact.created_at, id: contact.id }))
        .sort((a, b) => b.at.localeCompare(a.at))
    : [...(latest ?? new Map<string, MessageRow>()).entries()]
        .filter(([, message]) => message.direction === "inbound")
        .map(([id, message]) => ({ contact: byId.get(id), at: message.created_at, id }))
        .filter((item) => item.contact)
        .sort((a, b) => b.at.localeCompare(a.at));

  const allQuiet = contacts.filter((contact) => {
    if (contact.stage !== "in_talks") return false;
    const stamp = contact.last_message_at ?? contact.created_at;
    return now - new Date(stamp).getTime() > STALE_MS;
  });

  const reminders = ((reminderData ?? []) as ReminderRow[]).map((reminder) => ({
    ...reminder,
    contactName: label(byId.get(reminder.contact_id), reminder.contact_id),
    overdue: new Date(reminder.due_at).getTime() < now,
  }));

  const overdueCount = reminders.filter((r) => r.overdue).length;

  return (
    <AppShell teamName={team.name} email={user.email ?? ""} role={role}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Today&apos;s Overview
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Everything that needs your team&apos;s attention across {team.name}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/contacts" className={secondaryButtonClass}>
            <ContactsIcon className="h-4 w-4" />
            Contacts
          </Link>
          <Link href="/inbox" className={primaryButtonClass}>
            <InboxIcon className="h-4 w-4" />
            Open Inbox
          </Link>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Due & overdue"
          value={reminders.length}
          hint={overdueCount > 0 ? `${overdueCount} overdue` : "Due today"}
          tone={overdueCount > 0 ? "danger" : "neutral"}
        />
        <StatCard
          label="Waiting for reply"
          value={allWaiting.length}
          hint="Customer spoke last"
          tone={allWaiting.length > 0 ? "emerald" : "neutral"}
        />
        <StatCard
          label="New & unassigned"
          value={allUnassigned.length}
          hint="Needs an owner"
          tone={allUnassigned.length > 0 ? "sky" : "neutral"}
        />
        <StatCard
          label="Quiet in Talks"
          value={allQuiet.length}
          hint="No activity in 3+ days"
          tone={allQuiet.length > 0 ? "amber" : "neutral"}
        />
      </div>

      <DayAgent
        closedIds={contacts.filter((contact) => contact.windowKnown && !replyWindow(contact.last_inbound_at).open).map((contact) => contact.id)}
      />

      {role === "owner" && (
        <Suspense fallback={null}>
          <OwnerKnowledgeNotices supabase={supabase} teamId={team.id} />
        </Suspense>
      )}

      {/* Action Queues */}
      <div className="grid gap-5 lg:grid-cols-2">
        <QueueCard
          title="Due and overdue"
          count={reminders.length}
          badgeTone={overdueCount > 0 ? "danger" : "neutral"}
        >
          {reminders.length ? (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {reminders.map((reminder) => (
                <li key={reminder.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <Link href={followUpHref(byId.get(reminder.contact_id), reminder.contact_id)} className="group flex min-w-0 items-start gap-3">
                    <Avatar label={reminder.contactName} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-zinc-900 group-hover:text-emerald-700 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                          {reminder.contactName}
                        </span>
                        {reminder.overdue && (
                          <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 ring-1 ring-red-200/80 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-900">
                            Overdue
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-zinc-500">
                        {new Date(reminder.due_at).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {reminder.note ? ` · ${reminder.note}` : ""}
                      </p>
                    </div>
                  </Link>
                  <form action={completeReminder} className="shrink-0">
                    <input type="hidden" name="id" value={reminder.id} />
                    <input type="hidden" name="contact_id" value={reminder.contact_id} />
                    <button
                      title="Mark done"
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300"
                    >
                      <CheckIcon className="h-3.5 w-3.5" />
                      Done
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={<ClockIcon className="h-5 w-5" />}>Nothing due today. You&apos;re caught up.</Empty>
          )}
        </QueueCard>

        <QueueCard
          title="Waiting for a reply"
          count={allWaiting.length}
          badgeTone={allWaiting.length > 0 ? "emerald" : "neutral"}
          action={
            <Link href="/inbox" className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400">
              View inbox
            </Link>
          }
        >
          {allWaiting.length ? (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {allWaiting.slice(0, 8).map((item) => {
                const name = label(item.contact);
                return (
                  <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <Link
                      href={chatHref(item.contact)}
                      className="group flex items-center justify-between gap-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar label={name} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-900 group-hover:text-emerald-700 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                            {name}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {new Date(item.at).toLocaleString([], {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200/80 transition group-hover:bg-emerald-600 group-hover:text-white dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900">
                        Reply
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty icon={<InboxIcon className="h-5 w-5" />}>No customer is waiting on a reply.</Empty>
          )}
        </QueueCard>

        <QueueCard
          title="New and unassigned"
          count={allUnassigned.length}
          badgeTone={allUnassigned.length > 0 ? "sky" : "neutral"}
          action={
            <Link
              href="/contacts?stage=new&assignee=none"
              className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Filter list
            </Link>
          }
        >
          {allUnassigned.length ? (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {allUnassigned.slice(0, 8).map((contact) => {
                const name = label(contact);
                return (
                  <li key={contact.id} className="py-3 first:pt-0 last:pb-0">
                    <Link href={`/contacts/${contact.id}`} className="group flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar label={name} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-900 group-hover:text-emerald-700 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                            {name}
                          </p>
                          <p className="text-xs tabular-nums text-zinc-500">+{contact.phone}</p>
                        </div>
                      </div>
                      <StageBadge stage={contact.stage} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty icon={<ContactsIcon className="h-5 w-5" />}>Every new lead has an owner.</Empty>
          )}
        </QueueCard>

        <QueueCard
          title="In Talks, quiet for 3+ days"
          count={allQuiet.length}
          badgeTone={allQuiet.length > 0 ? "amber" : "neutral"}
          action={
            <Link
              href="/contacts?stage=in_talks"
              className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              View all
            </Link>
          }
        >
          {allQuiet.length ? (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {allQuiet.slice(0, 8).map((contact) => {
                const name = label(contact);
                const stamp = contact.last_message_at ?? contact.created_at;
                return (
                  <li key={contact.id} className="py-3 first:pt-0 last:pb-0">
                    <Link href={chatHref(contact)} className="group flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar label={name} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-900 group-hover:text-emerald-700 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                            {name}
                          </p>
                          <p className="text-xs text-zinc-500">
                            Last activity {new Date(stamp).toLocaleDateString([], { month: "short", day: "numeric" })}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-zinc-500 group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                        Follow up →
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty icon={<ClockIcon className="h-5 w-5" />}>No quiet conversations right now.</Empty>
          )}
        </QueueCard>
      </div>
    </AppShell>
  );
}

type Tone = "neutral" | "emerald" | "danger" | "sky" | "amber";

const STAT_TONES: Record<Tone, string> = {
  neutral: "text-zinc-900 dark:text-zinc-100",
  emerald: "text-emerald-600 dark:text-emerald-400",
  danger: "text-red-600 dark:text-red-400",
  sky: "text-sky-600 dark:text-sky-400",
  amber: "text-amber-600 dark:text-amber-400",
};

const BADGE_TONES: Record<Tone, string> = {
  neutral: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
  emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
  danger: "bg-red-50 text-red-700 dark:bg-red-950/70 dark:text-red-300",
  sky: "bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300",
  amber: "bg-amber-50 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
};

function StatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: number;
  hint: string;
  tone: Tone;
}) {
  return (
    <div className={`${cardClass} p-4`}>
      <p className="text-xs font-medium text-zinc-500">{label}</p>
      <p className={`mt-2 text-2xl font-semibold tabular-nums tracking-tight ${STAT_TONES[tone]}`}>
        {value}
      </p>
      <p className="mt-1 text-xs text-zinc-500">{hint}</p>
    </div>
  );
}

function QueueCard({
  title,
  count,
  badgeTone,
  action,
  children,
}: {
  title: string;
  count: number;
  badgeTone: Tone;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={`${cardClass} flex flex-col overflow-hidden`}>
      <header className="flex items-center justify-between gap-2 border-b border-zinc-100 px-5 py-3.5 dark:border-zinc-800/80">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</h2>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${BADGE_TONES[badgeTone]}`}>
            {count}
          </span>
        </div>
        {action}
      </header>
      <div className="flex-1 p-5">{children}</div>
    </section>
  );
}

function windowClosed(contact: ContactRow | undefined): boolean {
  return Boolean(contact?.windowKnown && !replyWindow(contact.last_inbound_at).open);
}

function chatHref(contact: ContactRow | undefined): string {
  if (!contact) return "/inbox";
  return windowClosed(contact) ? `/inbox/${contact.id}?template=1` : `/inbox/${contact.id}`;
}

function followUpHref(contact: ContactRow | undefined, contactId: string): string {
  return windowClosed(contact) ? `/inbox/${contactId}?template=1` : `/contacts/${contactId}`;
}

async function loadLatestDirections(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
) {
  const { data } = await supabase
    .from("messages")
    .select("contact_id, direction, created_at")
    .eq("team_id", teamId)
    .order("created_at", { ascending: false })
    .limit(300);
  const latest = new Map<string, MessageRow>();
  for (const message of (data ?? []) as MessageRow[]) {
    if (!latest.has(message.contact_id)) latest.set(message.contact_id, message);
  }
  return latest;
}

async function loadHomeContacts(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
): Promise<{ data: ContactRow[]; previewKnown: boolean }> {
  const columns = "id, name, phone, stage, assignee_id, last_message_at, created_at";
  const withDirection = await supabase
    .from("contacts")
    .select(`${columns}, last_inbound_at, last_message_direction`)
    .eq("team_id", teamId)
    .limit(200);
  if (!withDirection.error) {
    return {
      previewKnown: true,
      data: ((withDirection.data ?? []) as Omit<ContactRow, "windowKnown">[]).map((row) => ({
        ...row,
        last_message_direction: row.last_message_direction ?? null,
        windowKnown: true,
      })),
    };
  }
  if (!/last_message_direction/i.test(withDirection.error.message)) return { data: [], previewKnown: false };

  const full = await supabase
    .from("contacts")
    .select(`${columns}, last_inbound_at`)
    .eq("team_id", teamId)
    .limit(200);
  if (!full.error) {
    return {
      previewKnown: false,
      data: ((full.data ?? []) as Omit<ContactRow, "windowKnown" | "last_message_direction">[]).map((row) => ({
        ...row,
        last_message_direction: null,
        windowKnown: true,
      })),
    };
  }
  if (!/last_inbound_at/i.test(full.error.message)) return { data: [], previewKnown: false };
  const plain = await supabase.from("contacts").select(columns).eq("team_id", teamId).limit(200);
  return {
    previewKnown: false,
    data: ((plain.data ?? []) as Omit<ContactRow, "last_inbound_at" | "last_message_direction" | "windowKnown">[]).map(
      (row) => ({
        ...row,
        last_inbound_at: null,
        last_message_direction: null,
        windowKnown: false,
      }),
    ),
  };
}

async function OwnerKnowledgeNotices({
  supabase,
  teamId,
}: {
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"];
  teamId: string;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const since = weekAgo.toISOString();
  const [documents, gaps] = await Promise.all([
    supabase
      .from("knowledge_documents")
      .select("name, valid_until")
      .eq("team_id", teamId)
      .eq("is_current", true)
      .not("valid_until", "is", null)
      .lt("valid_until", today),
    supabase.from("knowledge_gaps").select("topic").eq("team_id", teamId).gte("created_at", since),
  ]);
  if (documents.error) return null;
  const expired = (documents.data ?? []) as { name: string; valid_until: string }[];
  const counts = new Map<string, { topic: string; count: number }>();
  for (const gap of (gaps.data ?? []) as { topic: string }[]) {
    const key = gap.topic.toLowerCase();
    const existing = counts.get(key);
    if (existing) existing.count += 1;
    else counts.set(key, { topic: gap.topic, count: 1 });
  }
  const topics = [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  if (expired.length === 0 && topics.length === 0) return null;
  return (
    <section className={`${cardClass} flex flex-col gap-2 p-5 text-sm`}>
      {expired.map((document) => (
        <p key={document.name} className="text-amber-800 dark:text-amber-300">
          {document.name} expired on {formatNoticeDay(document.valid_until)}.{" "}
          <Link href="/knowledge" className="font-medium underline">
            Upload the new one?
          </Link>
        </p>
      ))}
      {topics.map((topic) => (
        <p key={topic.topic} className="text-zinc-600 dark:text-zinc-300">
          {topic.topic} asked {topic.count} {topic.count === 1 ? "time" : "times"}, not in your documents
        </p>
      ))}
    </section>
  );
}

function formatNoticeDay(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString([], { day: "numeric", month: "short" });
}

function Empty({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-6 text-center text-zinc-400 dark:text-zinc-500">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800/80">
        {icon}
      </div>
      <p className="text-sm text-zinc-500">{children}</p>
    </div>
  );
}
