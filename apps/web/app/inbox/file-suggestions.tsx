"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { OutcomeDialog } from "@/components/outcome-dialog";
import { stageLabel } from "@/lib/contacts";
import {
  acceptDocumentDetails,
  acceptFollowUp,
  acceptStage,
  acceptTag,
  readCustomerFile,
  type ReadingField,
  type ReadingResult,
} from "./ai-actions";

type Kind = "id" | "medical" | "business";

export function FileSuggestions({
  contactId,
  messageId,
  initial,
}: {
  contactId: string;
  messageId: string;
  initial: ReadingResult;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>(initial.classification ?? "business");
  const [label, setLabel] = useState("");
  const [reading, setReading] = useState(initial.reading ?? "");
  const [fileName, setFileName] = useState(initial.fileName ?? "file");
  const [fields, setFields] = useState<ReadingField[]>(initial.fields ?? []);
  const [accepted, setAccepted] = useState<ReadingField[]>([]);
  const [stage, setStage] = useState(initial.stage ?? null);
  const [tag, setTag] = useState(initial.tag ?? null);
  const [followUp, setFollowUp] = useState(initial.followUp ?? null);
  const [outcome, setOutcome] = useState<"won" | "lost" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function apply(result: ReadingResult) {
    setReading(result.reading ?? "");
    setFileName(result.fileName ?? "file");
    setFields(result.fields ?? []);
    setAccepted([]);
    setStage(result.stage ?? null);
    setTag(result.tag ?? null);
    setFollowUp(result.followUp ?? null);
  }

  async function onClassify(next: Kind) {
    setKind(next);
    setError(null);
    setNote(null);
    if (next !== "business") {
      setFields([]);
      setStage(null);
      setTag(null);
      setFollowUp(null);
      if (next === "id") setReading("This looks like an ID document.");
      return;
    }
    setPending(true);
    const result = await readCustomerFile(messageId, { classification: "business", label });
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    apply(result);
  }

  async function onRelabel() {
    setPending(true);
    setError(null);
    const result = await readCustomerFile(messageId, { classification: "business", label });
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setKind("business");
    apply(result);
  }

  function take(field: ReadingField) {
    setAccepted((current) => [...current, field]);
    setFields((current) => current.filter((item) => item !== field));
  }

  async function onSave() {
    setPending(true);
    setError(null);
    const today = new Date().toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
    const result =
      kind === "id"
        ? await acceptDocumentDetails(
            contactId,
            fileName,
            `ID received on ${today}.`,
            [{ label: "ID received", value: today, quote: "", page: 1, unsure: false }],
            false,
          )
        : await acceptDocumentDetails(contactId, fileName, reading, accepted, kind === "medical");
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setAccepted([]);
    setNote(kind === "id" ? "Noted that an ID was received." : "Saved on the contact.");
    router.refresh();
  }

  async function onStage(next: string, reason: string | null, reasonNote: string | null) {
    setPending(true);
    const result = await acceptStage(contactId, next, { reason, note: reasonNote });
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setStage(null);
    setOutcome(null);
    setNote(`Stage set to ${stageLabel(next)}.`);
    router.refresh();
  }

  return (
    <div className="flex w-full flex-col gap-2 rounded-lg border border-zinc-200 bg-white/80 p-3 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950/40 dark:text-zinc-100">
      <p className="text-sm leading-relaxed whitespace-pre-wrap">{reading}</p>
      {kind === "medical" && <p className="text-xs font-medium text-amber-700 dark:text-amber-300">Not medical advice.</p>}
      <label className="text-xs text-zinc-500">
        Classification
        <select
          value={kind}
          onChange={(event) => void onClassify(event.target.value as Kind)}
          className="mt-1 block rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
        >
          <option value="business">Business document</option>
          <option value="id">ID document</option>
          <option value="medical">Medical document</option>
        </select>
      </label>
      {kind === "business" && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Business type, if this file needs a different one"
            className="min-w-48 flex-1 rounded-lg border border-zinc-200 px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
          />
          <button type="button" disabled={pending} onClick={() => void onRelabel()} className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">
            Update suggestions
          </button>
        </div>
      )}
      {fields.map((field) => (
        <FieldRow key={`${field.label}-${field.value}`} field={field} onAccept={() => take(field)} onSkip={() => setFields((current) => current.filter((item) => item !== field))} onEdit={(value) => setFields((current) => current.map((item) => (item === field ? { ...item, value } : item)))} />
      ))}
      {kind === "business" && stage && (
        <p className="text-xs">
          Suggest stage {stageLabel(stage)}.{" "}
          <button type="button" className="font-medium text-emerald-700 hover:underline" onClick={() => (stage === "won" || stage === "lost" ? setOutcome(stage) : void onStage(stage, null, null))}>
            Apply
          </button>
        </p>
      )}
      {kind === "business" && tag && (
        <p className="text-xs">
          Suggest tag {tag}.{" "}
          <button
            type="button"
            className="font-medium text-emerald-700 hover:underline"
            onClick={() => {
              void acceptTag(contactId, tag).then((result) => {
                if (result.error) setError(result.error);
                else {
                  setTag(null);
                  router.refresh();
                }
              });
            }}
          >
            Add
          </button>
        </p>
      )}
      {kind === "business" && followUp && (
        <p className="text-xs">
          Follow up {new Date(followUp.due_at).toLocaleString()}: {followUp.note}.{" "}
          <button
            type="button"
            className="font-medium text-emerald-700 hover:underline"
            onClick={() => {
              void acceptFollowUp(contactId, followUp.due_at, followUp.note).then((result) => {
                if (result.error) setError(result.error);
                else {
                  setFollowUp(null);
                  router.refresh();
                }
              });
            }}
          >
            Save follow-up
          </button>
        </p>
      )}
      <button type="button" disabled={pending || (kind === "business" && accepted.length === 0)} onClick={() => void onSave()} className="self-start text-xs font-medium text-emerald-700 hover:underline disabled:opacity-50 dark:text-emerald-300">
        {kind === "id" ? "Note ID received" : kind === "medical" ? "Save summary as a note" : "Save accepted details"}
      </button>
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
      {note && <p className="text-xs text-zinc-500">{note}</p>}
      {outcome && (
        <OutcomeDialog
          stage={outcome}
          pending={pending}
          error={error}
          onCancel={() => setOutcome(null)}
          onSkip={(reasonNote) => void onStage(outcome, null, reasonNote)}
          onSave={(reason, reasonNote) => void onStage(outcome, reason, reasonNote)}
        />
      )}
    </div>
  );
}

function FieldRow({
  field,
  onAccept,
  onSkip,
  onEdit,
}: {
  field: ReadingField;
  onAccept: () => void;
  onSkip: () => void;
  onEdit: (value: string) => void;
}) {
  return (
    <div className={`rounded-lg border px-2 py-2 text-xs ${field.unsure ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40" : "border-zinc-200 dark:border-zinc-700"}`}>
      <p className="font-medium">{field.label}</p>
      <input value={field.value} onChange={(event) => onEdit(event.target.value)} className="mt-1 w-full rounded border border-zinc-200 bg-white px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900" />
      <p className="mt-1 text-zinc-500">
        p.{field.page}: <mark className="rounded bg-amber-200 px-0.5 text-zinc-950">{field.quote}</mark>
      </p>
      <div className="mt-1 flex gap-2">
        <button type="button" onClick={onAccept} className="font-medium text-emerald-700 hover:underline">
          Accept
        </button>
        <button type="button" onClick={onSkip} className="text-zinc-500 hover:underline">
          Skip
        </button>
      </div>
    </div>
  );
}
