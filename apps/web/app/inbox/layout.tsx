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
};

type MessageRow = {
  contact_id: string;
  direction: "inbound" | "outbound";
  body: string | null;
  created_at: string;
};

export default async function InboxLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, team, role } = await requireTeam();

  const contacts = await loadContacts(supabase, team.id);
  const latest = await loadLatestMessages(supabase, team.id, contacts);

  const items: Conversation[] = contacts.map((contact) => {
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

  return (
    <AppShell teamName={team.name} email={user.email ?? ""} role={role} fullBleed>
      <InboxShell items={items}>{children}</InboxShell>
      <LiveRefresh teamId={team.id} />
    </AppShell>
  );
}

async function loadContacts(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
) {
  const contacts: ContactRow[] = [];
  for (let from = 0; contacts.length < 10000; from += 1000) {
    const { data, error } = await supabase
      .from("contacts")
      .select("id, name, phone, stage, last_message_at")
      .eq("team_id", teamId)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .range(from, from + 999);
    if (error || !data?.length) break;
    contacts.push(...(data as ContactRow[]));
    if (data.length < 1000) break;
  }
  return contacts;
}

async function loadLatestMessages(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
  contacts: ContactRow[],
) {
  const need = new Set(contacts.filter((contact) => contact.last_message_at).map((contact) => contact.id));
  const latest = new Map<string, MessageRow>();
  for (let from = 0; need.size > 0 && from < 20000; from += 1000) {
    const { data, error } = await supabase
      .from("messages")
      .select("contact_id, direction, body, created_at")
      .eq("team_id", teamId)
      .order("created_at", { ascending: false })
      .range(from, from + 999);
    if (error || !data?.length) break;
    for (const message of data as MessageRow[]) {
      if (!need.has(message.contact_id)) continue;
      latest.set(message.contact_id, message);
      need.delete(message.contact_id);
    }
    if (data.length < 1000) break;
  }
  return latest;
}
