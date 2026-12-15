import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeam } from "@/lib/team";
import { type Member } from "@/lib/contacts";
import { ArrowLeftIcon, NoteIcon, StatusDeliveredIcon, StatusFailedIcon, StatusReadIcon, StatusSentIcon } from "@/components/icons";
import { Avatar, secondaryButtonClass, StageBadge } from "@/components/ui";
import { historySentence, type ContactEvent } from "@/lib/history";
import { replyWindow } from "@/lib/reply-window";
import { readWaTemplates } from "@/lib/wa-template";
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
      deliveryStatus: string | null;
      deliveryError: string | null;
      messageKind: string | null;
      templateName: string | null;
    }
  | { kind: "note"; id: string; at: string; body: string; authorId: string | null }
  | { kind: "change"; id: string; at: string; text: string };

export default async function ThreadPage(props: PageProps<"/inbox/[id]">) {
  const { id } = await props.params;
  const searchParams = await props.searchParams;
  const openTemplate = searchParams.template === "1" || (Array.isArray(searchParams.template) && searchParams.template.includes("1"));
  const { supabase, team } = await requireTeam();

  const [{ data: contact }, messageResult, { data: notes }, { data: templates }, waTemplateResult, { data: membersData }, eventResult] =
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
      supabase
        .from("whatsapp_templates")
        .select("id, name, language, status, header_text, body_text, footer_text, variables, needs_media")
        .eq("team_id", team.id)
        .order("name"),
      supabase.rpc("team_members_with_email", { t: team.id }),
      supabase
        .from("contact_events")
        .select("id, actor_id, kind, source, stage, assignee_id, tag, reason, reason_note, created_at")
        .eq("contact_id", id)
        .order("created_at", { ascending: true }),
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
      deliveryStatus: message.delivery_status ?? null,
      deliveryError: message.delivery_error ?? null,
      messageKind: message.message_kind ?? null,
      templateName: message.template_name ?? null,
    })),
    ...(notes ?? []).map((note) => ({
      kind: "note" as const,
      id: note.id,
      at: note.created_at,
      body: note.body,
      authorId: note.author_id,
    })),
    ...(eventResult.error ? [] : ((eventResult.data ?? []) as ContactEvent[])).map((event) => ({
      kind: "change" as const,
      id: event.id,
      at: event.created_at,
      text: historySentence(event, emailOf(event.actor_id), event.assignee_id ? emailOf(event.assignee_id) : null),
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const lastInbound = [...items]
    .reverse()
    .find((item) => item.kind === "message" && item.direction === "inbound");
  const windowState = replyWindow(lastInbound?.at ?? null);
  const waTemplates = waTemplateResult.error ? [] : readWaTemplates(waTemplateResult.data);
  const hasHistory = items.some((item) => item.kind === "change");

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
            <p className={`text-xs ${windowState.open ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>
              {windowState.label}
            </p>
          </div>
        </div>
        <Link href={`/contacts/${contact.id}`} className={`${secondaryButtonClass} shrink-0 px-3 py-1.5 text-xs`}>
          Contact details
        </Link>
      </header>

      <GuideBanner contactId={contact.id} windowOpen={windowState.open} />

      {hasHistory && (
        <>
          <input id="show-changes" type="checkbox" defaultChecked className="peer sr-only" />
          <label htmlFor="show-changes" className="px-4 pt-3 text-xs font-medium text-zinc-500">
            Show changes
          </label>
        </>
      )}

      <div
        className={`flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-5 sm:px-6 ${
          hasHistory ? "peer-[:not(:checked)]:[&_[data-history]]:hidden" : ""
        }`}
      >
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
            ) : item.kind === "change" ? (
              <p key={item.id} data-history className="text-center text-xs text-zinc-400">
                {item.text}
              </p>
            ) : (
              <article
                key={item.id}
                className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-2xs sm:max-w-[70%] ${
                  item.direction === "outbound"
                    ? "self-end rounded-br-sm bg-emerald-600 text-white"
                    : "self-start rounded-bl-sm border border-zinc-200/80 bg-white text-zinc-900 dark:border-zinc-800 dark:bg-[#131917] dark:text-zinc-100"
                }`}
              >
                {item.messageKind === "template" && (
                  <p className="mb-1 text-[11px] font-semibold tracking-wide text-emerald-100/90 uppercase">
                    Template{item.templateName ? ` · ${item.templateName}` : ""}
                  </p>
                )}
                <MessageBody item={item} contactId={contact.id} />
                <p
                  className={`mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] ${
                    item.direction === "outbound" ? "text-emerald-100/85" : "text-zinc-400 dark:text-zinc-500"
                  }`}
                >
                  <span>
                    {item.direction === "outbound" ? emailOf(item.sentBy) : "Customer"} ·{" "}
                    {new Date(item.at).toLocaleString([], {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  {item.direction === "outbound" && (
                    <DeliveryMark status={item.deliveryStatus} error={item.deliveryError} />
                  )}
                </p>
              </article>
            ),
          )
        ) : (
          <div className="my-auto text-center text-sm text-zinc-500">
            {windowState.open
              ? "No messages yet. Send the first reply below."
              : "No messages yet. Send an approved template below."}
          </div>
        )}
      </div>

      <ThreadFooter
        contactId={contact.id}
        contactName={contact.name}
        templates={(templates ?? []) as QuickReply[]}
        waTemplates={waTemplates}
        windowOpen={windowState.open}
        openTemplate={openTemplate}
      />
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
  delivery_status?: string | null;
  delivery_error?: string | null;
  message_kind?: string | null;
  template_name?: string | null;
};

async function loadMessages(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  contactId: string,
): Promise<MessageRow[] | null> {
  const attempts = [
    "id, direction, body, sent_by, created_at, media_id, media_kind, media_filename, delivery_status, delivery_error, message_kind, template_name",
    "id, direction, body, sent_by, created_at, media_id, media_kind, media_filename, delivery_status, delivery_error",
    "id, direction, body, sent_by, created_at, media_id, media_kind, media_filename",
    "id, direction, body, sent_by, created_at",
  ];
  for (const [index, columns] of attempts.entries()) {
    const result = await supabase
      .from("messages")
      .select(columns)
      .eq("contact_id", contactId)
      .order("created_at", { ascending: true });
    if (!result.error) return result.data as unknown as MessageRow[] | null;
    const optional = /message_kind|template_name|delivery_|media_/i.test(result.error.message);
    if (!optional || index === attempts.length - 1) return null;
  }
  return null;
}

function MessageBody({ item, contactId }: { item: Extract<TimelineItem, { kind: "message" }>; contactId: string }) {
  const text = item.mediaId ? caption(item.body, item.mediaKind) : item.body;
  return (
    <div className="flex flex-col gap-2">
      {item.mediaId && (
        <MessageMedia
          messageId={item.id}
          contactId={contactId}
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

function DeliveryMark({ status, error }: { status: string | null; error: string | null }) {
  if (status !== "sent" && status !== "delivered" && status !== "read" && status !== "failed") return null;
  const label = status === "sent" ? "Sent" : status === "delivered" ? "Delivered" : status === "read" ? "Read" : "Failed";
  const Icon =
    status === "sent"
      ? StatusSentIcon
      : status === "delivered"
        ? StatusDeliveredIcon
        : status === "read"
          ? StatusReadIcon
          : StatusFailedIcon;
  return (
    <span className="inline-flex items-center gap-1">
      <Icon className="h-3 w-3" />
      <span>
        {label}
        {status === "failed" && error ? ` · ${error}` : ""}
      </span>
    </span>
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
