import { requireTeam } from "@/lib/team";
import { type Member } from "@/lib/contacts";
import { contactsToCsv, type ContactCsvRow } from "@/lib/csv-contacts";
import { reasonLabel } from "@/lib/history";

export async function GET() {
  const { supabase, team } = await requireTeam();
  const { data: membersData, error: membersError } = await supabase.rpc("team_members_with_email", {
    t: team.id,
  });
  if (membersError) return new Response(membersError.message, { status: 500 });
  const members = (membersData ?? []) as Member[];
  const emailOf = new Map(members.map((member) => [member.user_id, member.email]));

  const rows: ContactCsvRow[] = [];
  for (let from = 0; rows.length < 10000; from += 1000) {
    const page = await loadExportPage(supabase, team.id, from);
    if (page.error) return new Response(page.error, { status: 500 });
    for (const contact of page.rows) {
      const stage = String(contact.stage);
      rows.push({
        name: contact.name,
        phone: String(contact.phone),
        stage,
        assignee: contact.assignee_id ? (emailOf.get(contact.assignee_id) ?? "") : "",
        tags: Array.isArray(contact.tags) ? contact.tags.map(String) : [],
        reason: stage === "won" || stage === "lost" ? reasonLabel(stage, contact.outcome_reason ?? null) : "",
        note: contact.outcome_note ?? "",
      });
    }
    if (page.rows.length < 1000) break;
  }

  return new Response(contactsToCsv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="contacts.csv"',
      "cache-control": "no-store",
    },
  });
}

type ExportContact = {
  name: string | null;
  phone: string;
  stage: string;
  assignee_id: string | null;
  tags: unknown;
  outcome_reason: string | null;
  outcome_note: string | null;
};

async function loadExportPage(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
  from: number,
): Promise<{ rows: ExportContact[]; error?: string }> {
  const full = await supabase
    .from("contacts")
    .select("name, phone, stage, assignee_id, tags, outcome_reason, outcome_note")
    .eq("team_id", teamId)
    .order("name", { ascending: true, nullsFirst: false })
    .order("phone")
    .range(from, from + 999);
  if (!full.error) return { rows: (full.data ?? []) as unknown as ExportContact[] };
  if (!/outcome_/i.test(full.error.message)) return { rows: [], error: full.error.message };
  const plain = await supabase
    .from("contacts")
    .select("name, phone, stage, assignee_id, tags")
    .eq("team_id", teamId)
    .order("name", { ascending: true, nullsFirst: false })
    .order("phone")
    .range(from, from + 999);
  if (plain.error) return { rows: [], error: plain.error.message };
  return {
    rows: ((plain.data ?? []) as unknown as Omit<ExportContact, "outcome_reason" | "outcome_note">[]).map((row) => ({
      ...row,
      outcome_reason: null,
      outcome_note: null,
    })),
  };
}
