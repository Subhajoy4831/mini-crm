import { STAGES, isStage, normalizePhone, normalizeTag, type Stage } from "@/lib/contacts";
import { reasonValue } from "@/lib/history";

export const CSV_HEADERS = ["name", "phone", "stage", "assignee", "tags", "reason", "note"] as const;
const MAX_ROWS = 500;
const MAX_TAGS = 20;
const MAX_NAME = 120;

export type ContactCsvRow = {
  name: string | null;
  phone: string;
  stage: string;
  assignee: string;
  tags: string[];
  reason: string;
  note: string;
};

export type PlannedContact = {
  row: number;
  name: string | null;
  phone: string;
  stage: Stage;
  assigneeEmail: string | null;
  tags: string[];
  outcomeReason: string | null;
  outcomeNote: string | null;
};

export type ImportPlan = {
  error?: string;
  contacts: PlannedContact[];
  skipped: number;
  problems: string[];
};

const HEADER_ALIASES: Record<string, "name" | "phone" | "stage" | "assignee" | "tags" | "reason" | "note"> = {
  name: "name",
  phone: "phone",
  "phone number": "phone",
  mobile: "phone",
  stage: "stage",
  assignee: "assignee",
  "assignee email": "assignee",
  owner: "assignee",
  tags: "tags",
  tag: "tags",
  reason: "reason",
  "won reason": "reason",
  "lost reason": "reason",
  note: "note",
  "reason note": "note",
};

export function parseCsv(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i++;
          continue;
        }
        quoted = false;
        continue;
      }
      cell += ch;
      continue;
    }
    if (ch === '"' && cell === "") {
      quoted = true;
      continue;
    }
    if (ch === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (ch === "\n") {
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += ch;
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((value) => value.trim() !== "")) rows.push(row);
  }
  return rows;
}

function plainCell(value: string): string {
  const trimmed = value.trim();
  return trimmed.startsWith("'") ? trimmed.slice(1).trim() : trimmed;
}

function csvCell(value: string): string {
  let text = value.replace(/[\r\n]+/g, " ").trim();
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  if (/[",]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function contactsToCsv(rows: ContactCsvRow[]): string {
  const lines = [CSV_HEADERS.join(",")];
  for (const row of rows) {
    lines.push(
      [
        csvCell(row.name ?? ""),
        csvCell(row.phone),
        csvCell(row.stage),
        csvCell(row.assignee),
        csvCell(row.tags.join(";")),
        csvCell(row.reason),
        csvCell(row.note),
      ].join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function stageOf(value: string): Stage | null {
  if (!value) return "new";
  const stored = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (isStage(stored)) return stored;
  const label = STAGES.find((stage) => stage.label.toLowerCase() === value.trim().toLowerCase());
  return label?.value ?? null;
}

export function planContactImport(
  text: string,
  existingPhones: Set<string>,
  memberEmails: Set<string>,
): ImportPlan {
  if (text.length > 1_000_000) return { error: "The file is larger than 1 MB.", contacts: [], skipped: 0, problems: [] };
  const table = parseCsv(text);
  if (table.length === 0) return { error: "The file is empty.", contacts: [], skipped: 0, problems: [] };

  const header = table[0].map((cell) => plainCell(cell).toLowerCase());
  const columns = header.map((cell) => HEADER_ALIASES[cell]);
  if (!columns.includes("phone")) {
    return {
      error: "The first row needs a phone column. Use name, phone, stage, assignee, tags.",
      contacts: [],
      skipped: 0,
      problems: [],
    };
  }

  const data = table.slice(1);
  if (data.length > MAX_ROWS) {
    return { error: `A file can add up to ${MAX_ROWS} contacts.`, contacts: [], skipped: 0, problems: [] };
  }

  const seen = new Set<string>();
  const contacts: PlannedContact[] = [];
  const problems: string[] = [];
  let skipped = 0;

  data.forEach((cells, index) => {
    const row = index + 2;
    const value = (key: "name" | "phone" | "stage" | "assignee" | "tags" | "reason" | "note") => {
      const at = columns.indexOf(key);
      return at === -1 ? "" : plainCell(cells[at] ?? "");
    };
    const phone = normalizePhone(value("phone"));
    if (!phone) {
      problems.push(`Row ${row}: enter the number with the country code, 8 to 15 digits.`);
      return;
    }
    if (seen.has(phone)) {
      problems.push(`Row ${row}: this number is already on an earlier row.`);
      return;
    }
    seen.add(phone);
    if (existingPhones.has(phone)) {
      skipped += 1;
      return;
    }

    const stage = columns.includes("stage") ? stageOf(value("stage")) : "new";
    if (!stage) {
      problems.push(`Row ${row}: stage must be new, in_talks, won, or lost.`);
      return;
    }

    const assigneeEmail = value("assignee").toLowerCase();
    if (assigneeEmail && !memberEmails.has(assigneeEmail)) {
      problems.push(`Row ${row}: no teammate uses ${value("assignee")}.`);
      return;
    }

    const tags: string[] = [];
    for (const part of value("tags").split(/[;|]/)) {
      const tag = normalizeTag(part);
      if (tag && !tags.includes(tag)) tags.push(tag);
      if (tags.length >= MAX_TAGS) break;
    }

    let outcomeReason: string | null = null;
    let outcomeNote: string | null = null;
    if (stage === "won" || stage === "lost") {
      const parsed = reasonValue(stage, value("reason"));
      if (parsed === undefined) {
        problems.push(`Row ${row}: that reason is not one of the Won or Lost choices.`);
        return;
      }
      outcomeReason = parsed;
      outcomeNote = value("note").replace(/[\r\n]+/g, " ").trim().slice(0, 200) || null;
    }

    const name = value("name").slice(0, MAX_NAME);
    contacts.push({
      row,
      name: name || null,
      phone,
      stage,
      assigneeEmail: assigneeEmail || null,
      tags,
      outcomeReason,
      outcomeNote,
    });
  });

  return { contacts, skipped, problems };
}
