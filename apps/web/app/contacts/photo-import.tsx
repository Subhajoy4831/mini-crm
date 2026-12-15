"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { inputClass, secondaryButtonClass } from "@/components/ui";
import { STAGES, type Member, type Stage } from "@/lib/contacts";
import { readPhone } from "@/lib/import-phone";
import { commitPhotoImport, discardPhotoImport, stagePhotoImport, type StagedImport, type StagedRow } from "./photo-actions";

export function PhotoImport({ members }: { members: Member[] }) {
  const [state, action, pending] = useActionState<StagedImport | undefined, FormData>(stagePhotoImport, undefined);
  const staged = state && state.rows.length > 0 && !state.error ? state : null;

  return (
    <div className="flex flex-col gap-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
      <form action={action} className="flex flex-col gap-2">
        <p className="text-xs text-zinc-500">
          Import from photo or file. A register, visiting cards, a spreadsheet, or a WhatsApp chat export. Nothing is saved until you confirm. Nobody is messaged.
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="file"
            name="files"
            multiple
            accept="image/*,.pdf,.csv,.xlsx,.txt,.zip"
            required={!staged}
            aria-label="Photos or a file"
            className="max-w-full text-xs text-zinc-600 file:mr-3 file:rounded-lg file:border file:border-zinc-200 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-zinc-700 dark:text-zinc-300 dark:file:border-zinc-700 dark:file:bg-zinc-900 dark:file:text-zinc-200"
          />
          <button disabled={pending} className={secondaryButtonClass}>
            {pending ? "Reading…" : "Import from photo or file"}
          </button>
        </div>
      </form>
      {state?.error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{state.error}</p>}
      {staged && <Review key={staged.batchId} staged={staged} members={members} />}
    </div>
  );
}

function Review({ staged, members }: { staged: StagedImport; members: Member[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(staged.rows);
  const [stage, setStage] = useState<Stage>("new");
  const [tag, setTag] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const taken = new Set(staged.taken ?? []);

  function update(key: string, field: "name" | "phone" | "asked" | "date", value: string) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, [field]: value, unsure: row.unsure.filter((item) => item !== field) } : row)));
  }

  const usable = rows.filter((row) => canImport(row, rows, taken));

  async function onImport() {
    setPending(true);
    setError(null);
    const result = await commitPhotoImport({
      batchId: staged.batchId,
      source: staged.source,
      rows,
      stage,
      tag,
      assigneeId,
      chat: staged.chat,
      summary: staged.summary,
    });
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  async function onDiscard() {
    setPending(true);
    await discardPhotoImport(staged.batchId);
    setRows([]);
    setPending(false);
    router.refresh();
  }

  if (rows.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <select value={stage} onChange={(event) => setStage(event.target.value as Stage)} aria-label="Stage for all" className={inputClass}>
          {STAGES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <input value={tag} onChange={(event) => setTag(event.target.value)} placeholder="Tag for all" aria-label="Tag for all" className={inputClass} />
        <select value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} aria-label="Assignee for all" className={inputClass}>
          <option value="">Unassigned</option>
          {members.map((member) => (
            <option key={member.user_id} value={member.user_id}>
              {member.email}
            </option>
          ))}
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="text-zinc-500">
            <tr>
              <th className="py-1 pr-2 font-medium">Source</th>
              <th className="py-1 pr-2 font-medium">Name</th>
              <th className="py-1 pr-2 font-medium">Phone</th>
              <th className="py-1 pr-2 font-medium">Asked about</th>
              <th className="py-1 pr-2 font-medium">Date</th>
              <th className="py-1 font-medium" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const phone = readPhone(row.phone);
              const duplicate = isDuplicate(row, rows, taken);
              const blocked = !phone.digits;
              return (
                <tr key={row.key} className={blocked ? "bg-red-50 dark:bg-red-950/30" : undefined}>
                  <td className="py-1 pr-2 align-top">
                    {isPicture(row.source) ? (
                      <button type="button" onClick={() => setPreview(row.source)} className="block">
                        {/* Preview of the page this row was read from. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={fileUrl(staged.batchId, row.source)} alt="" className="h-12 w-12 rounded object-cover" />
                      </button>
                    ) : (
                      <span className="text-zinc-400">{row.source || "File"}</span>
                    )}
                    {row.quote && <p className="mt-1 max-w-36 text-[11px] text-zinc-500">{row.quote}</p>}
                  </td>
                  {(["name", "phone", "asked", "date"] as const).map((field) => (
                    <td key={field} className="py-1 pr-2 align-top">
                      <input
                        value={row[field]}
                        onChange={(event) => update(row.key, field, event.target.value)}
                        aria-label={field}
                        className={`${inputClass} w-full ${row.unsure.includes(field) ? "border-amber-400 bg-amber-50 dark:bg-amber-950/40" : ""}`}
                      />
                      {field === "phone" && phone.assumed && <p className="mt-1 text-[11px] text-zinc-500">Assumed +91</p>}
                      {field === "phone" && duplicate && <p className="mt-1 text-[11px] font-medium text-zinc-500">Already in contacts</p>}
                      {field === "phone" && blocked && <p className="mt-1 text-[11px] font-medium text-red-600">Needs a usable phone</p>}
                    </td>
                  ))}
                  <td className="py-1 align-top">
                    <button type="button" className="text-zinc-500 hover:underline" onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}>
                      Remove
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending || usable.length === 0} onClick={onImport} className={secondaryButtonClass}>
          {pending ? "Importing…" : `Import ${usable.length} ${usable.length === 1 ? "contact" : "contacts"}`}
        </button>
        <button type="button" disabled={pending} onClick={onDiscard} className="text-xs font-medium text-zinc-500 hover:underline">
          Discard
        </button>
      </div>
      {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4" onMouseDown={() => setPreview(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fileUrl(staged.batchId, preview)} alt="" className="max-h-[80vh] max-w-full rounded-lg" />
        </div>
      )}
    </div>
  );
}

function canImport(row: StagedRow, rows: StagedRow[], taken: Set<string>): boolean {
  return Boolean(readPhone(row.phone).digits) && !isDuplicate(row, rows, taken);
}

function isDuplicate(row: StagedRow, rows: StagedRow[], taken: Set<string>): boolean {
  const digits = readPhone(row.phone).digits;
  if (!digits) return false;
  if (taken.has(digits)) return true;
  return rows.some((other) => other.key !== row.key && readPhone(other.phone).digits === digits);
}

function isPicture(name: string): boolean {
  return /\.(png|jpe?g|webp|gif)$/i.test(name);
}

function fileUrl(batchId: string, name: string): string {
  return `/imports/file/${batchId}/${encodeURIComponent(name)}`;
}
