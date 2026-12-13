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

  const [{ data: contacts }, { data: recent }] = await Promise.all([
    supabase
      .from("contacts")
      .select("id, name, phone, stage, last_message_at")
      .eq("team_id", team.id)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("messages")
      .select("contact_id, direction, body, created_at")
      .eq("team_id", team.id)
      .order("created_at", { ascending: false })
      .limit(300),
  ]);

  const latest = new Map<string, MessageRow>();
  for (const message of (recent ?? []) as MessageRow[]) {
    if (!latest.has(message.contact_id)) latest.set(message.contact_id, message);
  }

  const items: Conversation[] = ((contacts ?? []) as ContactRow[]).map((contact) => {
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
