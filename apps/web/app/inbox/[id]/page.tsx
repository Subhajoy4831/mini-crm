import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeam } from "@/lib/team";
import { type Member } from "@/lib/contacts";
import { ArrowLeftIcon, NoteIcon } from "@/components/icons";
import { Avatar, secondaryButtonClass, StageBadge } from "@/components/ui";
import { type QuickReply } from "../composer";
import { MessageMedia } from "../message-media";
import { GuideBanner } from "../guide-banner";
import { ThreadFooter } from "../thread-footer";

export const instant = false;

type TimelineItem =
  | {
      kind: "message";
      id: string;
      at: string;
      direction: "inbound" | "outbound";
      body: string | null;
      sentBy: string | null;
      mediaId: string | null;
      mediaKind: string | null;
      mediaFilename: string | null;
    }
  | { kind: "note"; id: string; at: string; body: string; authorId: string | null };

export default async function ThreadPage(props: PageProps<"/inbox/[id]">) {
  const { id } = await props.params;
  const { supabase, team } = await requireTeam();

  const [{ data: contact }, messageResult, { data: notes }, { data: templates }, { data: membersData }] =
    await Promise.all([
      supabase
        .from("contacts")
        .select("id, name, phone, stage")
        .eq("id", id)
        .eq("team_id", team.id)
        .maybeSingle(),
      loadMessages(supabase, id),
      supabase
        .from("notes")
        .select("id, body, author_id, created_at")
        .eq("contact_id", id)
        .order("created_at", { ascending: true }),
      supabase.from("templates").select("id, title, body").eq("team_id", team.id).order("title"),
      supabase.rpc("team_members_with_email", { t: team.id }),
    ]);

  if (!contact) notFound();
  const members = (membersData ?? []) as Member[];
  const emailOf = (userId: string | null) =>
    members.find((member) => member.user_id === userId)?.email ?? "Former member";
  const displayName = contact.name || `+${contact.phone}`;

  const items: TimelineItem[] = [
    ...(messageResult ?? []).map((message) => ({
      kind: "message" as const,
      id: message.id,
      at: message.created_at,
      direction: message.direction as "inbound" | "outbound",
      body: message.body,
      sentBy: message.sent_by,
      mediaId: message.media_id ?? null,
      mediaKind: message.media_kind ?? null,
      mediaFilename: message.media_filename ?? null,
    })),
    ...(notes ?? []).map((note) => ({
      kind: "note" as const,
      id: note.id,
      at: note.created_at,
      body: note.body,
      authorId: note.author_id,
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-zinc-200/80 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-[#101513]">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/inbox"
            aria-label="Back to inbox"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 md:hidden dark:border-zinc-700 dark:text-zinc-300"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <Avatar label={displayName} size="md" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {displayName}
              </h1>
              <StageBadge stage={contact.stage} />
            </div>
            <p className="text-xs tabular-nums text-zinc-500">+{contact.phone}</p>
          </div>
        </div>
        <Link href={`/contacts/${contact.id}`} className={`${secondaryButtonClass} shrink-0 px-3 py-1.5 text-xs`}>
          Contact details
        </Link>
      </header>

      <GuideBanner contactId={contact.id} />

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-5 sm:px-6">
        {items.length ? (
          items.map((item) =>
            item.kind === "note" ? (
              <article
                key={item.id}
                className="mx-auto w-full max-w-xl rounded-xl border border-amber-200/90 bg-amber-50/90 px-4 py-3 text-sm text-amber-950 shadow-2xs dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-100"
              >
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-amber-700 uppercase dark:text-amber-300">
                  <NoteIcon className="h-3.5 w-3.5" />
                  Internal note
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">{item.body}</p>
                <p className="mt-1.5 text-[11px] text-amber-800/75 dark:text-amber-300/75">
                  {emailOf(item.authorId)} · {new Date(item.at).toLocaleString()}
                </p>
              </article>
            ) : (
              <article
                key={item.id}
                className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-2xs sm:max-w-[70%] ${
                  item.direction === "outbound"
                    ? "self-end rounded-br-sm bg-emerald-600 text-white"
                    : "self-start rounded-bl-sm border border-zinc-200/80 bg-white text-zinc-900 dark:border-zinc-800 dark:bg-[#131917] dark:text-zinc-100"
                }`}
              >
                <MessageBody item={item} />
                <p
                  className={`mt-1 text-[11px] ${
                    item.direction === "outbound" ? "text-emerald-100/85" : "text-zinc-400 dark:text-zinc-500"
                  }`}
                >
                  {item.direction === "outbound" ? emailOf(item.sentBy) : "Customer"} ·{" "}
                  {new Date(item.at).toLocaleString([], {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </article>
            ),
          )
        ) : (
          <div className="my-auto text-center text-sm text-zinc-500">
            No messages yet. Send the first reply below.
          </div>
        )}
      </div>

      <ThreadFooter contactId={contact.id} templates={(templates ?? []) as QuickReply[]} />
    </div>
  );
}

type MessageRow = {
  id: string;
  direction: string;
  body: string | null;
  sent_by: string | null;
  created_at: string;
  media_id?: string | null;
  media_kind?: string | null;
  media_filename?: string | null;
};

async function loadMessages(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  contactId: string,
): Promise<MessageRow[] | null> {
  const withMedia = await supabase
    .from("messages")
    .select("id, direction, body, sent_by, created_at, media_id, media_kind, media_filename")
    .eq("contact_id", contactId)
    .order("created_at", { ascending: true });
  if (!withMedia.error) return withMedia.data as MessageRow[] | null;
  if (!/media_/i.test(withMedia.error.message)) return null;
  const plain = await supabase
    .from("messages")
    .select("id, direction, body, sent_by, created_at")
    .eq("contact_id", contactId)
    .order("created_at", { ascending: true });
  return plain.data as MessageRow[] | null;
}

function MessageBody({ item }: { item: Extract<TimelineItem, { kind: "message" }> }) {
  const text = item.mediaId ? caption(item.body, item.mediaKind) : item.body;
  return (
    <div className="flex flex-col gap-2">
      {item.mediaId && (
        <MessageMedia
          messageId={item.id}
          kind={item.mediaKind}
          filename={item.mediaFilename}
          outbound={item.direction === "outbound"}
        />
      )}
      {text ? (
        <p className="whitespace-pre-wrap leading-relaxed">{text}</p>
      ) : (
        !item.mediaId && <p className="whitespace-pre-wrap leading-relaxed">(empty)</p>
      )}
    </div>
  );
}

function caption(body: string | null, kind: string | null) {
  if (!body) return null;
  if (!kind) return body;
  const label = `[${kind}]`;
  if (body === label) return null;
  if (body.startsWith(`${label} `)) return body.slice(label.length + 1).trim() || null;
  return body;
}
