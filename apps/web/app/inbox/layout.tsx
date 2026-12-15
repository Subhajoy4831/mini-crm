import { requireTeam } from "@/lib/team";
import { AppShell } from "@/components/app-shell";
import { InboxShell, type Conversation } from "./shell";
import { LiveRefresh } from "./live";

export const instant = false;

type ContactRow = {
  id: string;
  name: string | null;
  phone: string;
  stage: string;
  last_message_at: string | null;
  last_message_direction?: "inbound" | "outbound" | null;
  last_message_preview?: string | null;
};

type MessageRow = {
  contact_id: string;
  direction: "inbound" | "outbound";
  body: string | null;
  created_at: string;
};

export default async function InboxLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, team, role } = await requireTeam();

  const items = await loadConversations(supabase, team.id);

  return (
    <AppShell teamName={team.name} email={user.email ?? ""} role={role} fullBleed>
      <InboxShell items={items}>{children}</InboxShell>
      <LiveRefresh teamId={team.id} />
    </AppShell>
  );
}

async function loadConversations(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
): Promise<Conversation[]> {
  const preview = await loadContacts(supabase, teamId, true);
  if (preview.ok) {
    return preview.contacts.map((contact) => ({
      id: contact.id,
      title: contact.name || `+${contact.phone}`,
      phone: contact.phone,
      stage: contact.stage,
      preview: contact.last_message_preview ?? null,
      at: contact.last_message_at,
      waiting: contact.last_message_direction === "inbound",
    }));
  }

  const [contacts, firstMessages] = await Promise.all([
    loadContacts(supabase, teamId, false),
    loadMessagePage(supabase, teamId, 0),
  ]);
  const latest = await loadLatestMessages(supabase, teamId, contacts.contacts, firstMessages);
  return contacts.contacts.map((contact) => {
    const message = latest.get(contact.id);
    return {
      id: contact.id,
      title: contact.name || `+${contact.phone}`,
      phone: contact.phone,
      stage: contact.stage,
      preview: message?.body ?? null,
      at: message?.created_at ?? contact.last_message_at,
      waiting: message?.direction === "inbound",
    };
  });
}

async function loadContacts(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
  withPreview: boolean,
): Promise<{ ok: boolean; contacts: ContactRow[] }> {
  const contacts: ContactRow[] = [];
  for (let from = 0; contacts.length < 10000; from += 1000) {
    const page = withPreview
      ? await supabase
          .from("contacts")
          .select("id, name, phone, stage, last_message_at, last_message_direction, last_message_preview")
          .eq("team_id", teamId)
          .order("last_message_at", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false })
          .range(from, from + 999)
      : await supabase
          .from("contacts")
          .select("id, name, phone, stage, last_message_at")
          .eq("team_id", teamId)
          .order("last_message_at", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false })
          .range(from, from + 999);
    if (page.error) {
      if (withPreview && /last_message_direction|last_message_preview/i.test(page.error.message)) {
        return { ok: false, contacts: [] };
      }
      break;
    }
    if (!page.data?.length) break;
    contacts.push(...(page.data as ContactRow[]));
    if (page.data.length < 1000) break;
  }
  return { ok: true, contacts };
}

async function loadMessagePage(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
  from: number,
) {
  const { data, error } = await supabase
    .from("messages")
    .select("contact_id, direction, body, created_at")
    .eq("team_id", teamId)
    .order("created_at", { ascending: false })
    .range(from, from + 999);
  if (error || !data) return [] as MessageRow[];
  return data as MessageRow[];
}

async function loadLatestMessages(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
  contacts: ContactRow[],
  firstPage: MessageRow[],
) {
  const need = new Set(contacts.filter((contact) => contact.last_message_at).map((contact) => contact.id));
  const latest = new Map<string, MessageRow>();
  const take = (rows: MessageRow[]) => {
    for (const message of rows) {
      if (!need.has(message.contact_id)) continue;
      latest.set(message.contact_id, message);
      need.delete(message.contact_id);
    }
  };
  take(firstPage);
  for (let from = 1000; need.size > 0 && from < 20000 && firstPage.length === 1000; from += 1000) {
    const rows = await loadMessagePage(supabase, teamId, from);
    if (!rows.length) break;
    take(rows);
    if (rows.length < 1000) break;
  }
  return latest;
}
