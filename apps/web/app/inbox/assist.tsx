"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { OutcomeDialog } from "@/components/outcome-dialog";
import { SparklesIcon } from "@/components/icons";
import { stageLabel } from "@/lib/contacts";
import {
  acceptFollowUp,
  acceptStage,
  acceptTag,
  saveSummaryNote,
  suggestFollowUp,
  suggestQuickReply,
  suggestStage,
  summarizeContact,
  type FollowUpSuggestion,
  type QuickReplyMatch,
  type StageSuggestion,
} from "./ai-actions";
import type { QuickReply } from "./composer";
import { useInsertReply } from "./insert-reply";

const chipClass =
  "rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-200";

export function AssistPanel({
  contactId,
  templates,
  windowOpen,
}: {
  contactId: string;
  templates: QuickReply[];
  windowOpen: boolean;
}) {
  const [summary, setSummary] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summarizing, setSummarizing] = useState(false);

  const [suggestion, setSuggestion] = useState<FollowUpSuggestion | null>(null);
  const [followUpNote, setFollowUpNote] = useState<string | null>(null);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [noteStatus, setNoteStatus] = useState<string | null>(null);

  const [stageSuggestion, setStageSuggestion] = useState<StageSuggestion | null>(null);
  const [stageNote, setStageNote] = useState<string | null>(null);
  const [stageError, setStageError] = useState<string | null>(null);
  const [staging, setStaging] = useState(false);
  const [applying, setApplying] = useState(false);
  const [outcomeStage, setOutcomeStage] = useState<"won" | "lost" | null>(null);

  const [quickMatch, setQuickMatch] = useState<QuickReplyMatch | null>(null);
  const [quickNote, setQuickNote] = useState<string | null>(null);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [matching, setMatching] = useState(false);

  const router = useRouter();
  const insertReply = useInsertReply();

  async function onSummarize() {
    setSummarizing(true);
    setSummaryError(null);
    const result = await summarizeContact(contactId);
    setSummarizing(false);
    if (result.error) {
      setSummary(null);
      setSummaryError(result.error);
      return;
    }
    setSummary(result.summary ?? null);
  }

  async function onSuggest() {
    setSuggesting(true);
    setFollowUpError(null);
    setFollowUpNote(null);
    setSuggestion(null);
    const result = await suggestFollowUp(contactId);
    setSuggesting(false);
    if (result.error) {
      setFollowUpError(result.error);
      return;
    }
    if (!result.suggestion) {
      setFollowUpNote("Nothing in this conversation points to a time to follow up.");
      return;
    }
    setSuggestion(result.suggestion);
  }

  async function onAccept() {
    if (!suggestion) return;
    setSaving(true);
    setFollowUpError(null);
    const result = await acceptFollowUp(contactId, suggestion.due_at, suggestion.note);
    setSaving(false);
    if (result.error) {
      setFollowUpError(result.error);
      return;
    }
    setSuggestion(null);
    setFollowUpNote("Follow-up saved. It shows on this contact and on home when it is due.");
    router.refresh();
  }

  async function onSaveNote() {
    if (!summary) return;
    setSavingNote(true);
    setNoteStatus(null);
    setSummaryError(null);
    const result = await saveSummaryNote(contactId, summary);
    setSavingNote(false);
    if (result.error) {
      setSummaryError(result.error);
      return;
    }
    setNoteStatus("Saved as a note on this thread.");
    router.refresh();
  }

  async function onStage() {
    setStaging(true);
    setStageError(null);
    setStageNote(null);
    setStageSuggestion(null);
    const result = await suggestStage(contactId);
    setStaging(false);
    if (result.error) {
      setStageError(result.error);
      return;
    }
    if (!result.suggestion || (!result.suggestion.stage && !result.suggestion.tag)) {
      setStageNote("Nothing here suggests a different stage or a new tag.");
      return;
    }
    setStageSuggestion(result.suggestion);
  }

  async function commitStage(stage: string, reason: string | null, note: string | null) {
    setApplying(true);
    setStageError(null);
    const result = await acceptStage(contactId, stage, { reason, note });
    setApplying(false);
    if (result.error) {
      setStageError(result.error);
      return;
    }
    setOutcomeStage(null);
    setStageSuggestion((current) => (current ? { ...current, stage: null } : current));
    setStageNote(`Stage set to ${stageLabel(stage)}.`);
    router.refresh();
  }

  function onApplyStage() {
    if (!stageSuggestion?.stage) return;
    if (stageSuggestion.stage === "won" || stageSuggestion.stage === "lost") {
      setStageError(null);
      setOutcomeStage(stageSuggestion.stage);
      return;
    }
    void commitStage(stageSuggestion.stage, null, null);
  }

  async function onApplyTag() {
    if (!stageSuggestion?.tag) return;
    setApplying(true);
    setStageError(null);
    const result = await acceptTag(contactId, stageSuggestion.tag);
    setApplying(false);
    if (result.error) {
      setStageError(result.error);
      return;
    }
    setStageSuggestion((current) => (current ? { ...current, tag: null } : current));
    setStageNote(`Tag “${stageSuggestion.tag}” added.`);
    router.refresh();
  }

  async function onMatch() {
    setMatching(true);
    setQuickError(null);
    setQuickNote(null);
    setQuickMatch(null);
    const result = await suggestQuickReply(contactId);
    setMatching(false);
    if (result.error) {
      setQuickError(result.error);
      return;
    }
    if (!result.template) {
      setQuickNote("None of the saved replies fit this message.");
      return;
    }
    setQuickMatch(result.template);
  }

  function onUseQuickReply() {
    if (!quickMatch) return;
    if (!windowOpen) {
      setQuickNote("The reply window is closed. Send an approved template instead.");
      return;
    }
    const template = templates.find((item) => item.id === quickMatch.id);
    if (!template) {
      setQuickError("That quick reply is no longer saved.");
      return;
    }
    insertReply(template.body);
    setQuickMatch(null);
    setQuickNote(`“${template.title}” is in the composer. Edit it, then send.`);
  }

  return (
    <div className="flex flex-col gap-2 border-t border-zinc-200/80 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-[#101513]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500">
          <SparklesIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          Assist
        </span>
        <button
          type="button"
          onClick={onSummarize}
          disabled={summarizing}
          className={chipClass}
        >
          {summarizing ? "Summarizing…" : "Summarize"}
        </button>
        <button type="button" onClick={onSuggest} disabled={suggesting} className={chipClass}>
          {suggesting ? "Looking…" : "Suggest follow-up"}
        </button>
        <button type="button" onClick={onStage} disabled={staging} className={chipClass}>
          {staging ? "Looking…" : "Suggest stage"}
        </button>
        {windowOpen && templates.length > 0 && (
          <button type="button" onClick={onMatch} disabled={matching} className={chipClass}>
            {matching ? "Looking…" : "Match a quick reply"}
          </button>
        )}
      </div>

      {summaryError && <p className="text-xs font-medium text-red-600 dark:text-red-400">{summaryError}</p>}
      {summary && (
        <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 dark:border-emerald-900 dark:bg-emerald-950/40">
          <p className="text-sm leading-relaxed text-zinc-800 dark:text-zinc-100">{summary}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" onClick={onSaveNote} disabled={savingNote} className={chipClass}>
              {savingNote ? "Saving…" : "Save as note"}
            </button>
            {noteStatus && <p className="text-xs text-zinc-500">{noteStatus}</p>}
          </div>
        </div>
      )}

      {followUpError && <p className="text-xs font-medium text-red-600 dark:text-red-400">{followUpError}</p>}
      {followUpNote && <p className="text-xs text-zinc-500">{followUpNote}</p>}
      {suggestion && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900">
          <p className="text-sm text-zinc-800 dark:text-zinc-100">
            <span className="font-medium">{new Date(suggestion.due_at).toLocaleString()}</span>
            <span className="text-zinc-500"> · {suggestion.note}</span>
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSuggestion(null)}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={onAccept}
              disabled={saving}
              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save reminder"}
            </button>
          </div>
        </div>
      )}

      {stageError && <p className="text-xs font-medium text-red-600 dark:text-red-400">{stageError}</p>}
      {stageNote && <p className="text-xs text-zinc-500">{stageNote}</p>}
      {stageSuggestion && (stageSuggestion.stage || stageSuggestion.tag) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900">
          <p className="text-sm text-zinc-800 dark:text-zinc-100">
            {stageSuggestion.stage && <span className="font-medium">Stage: {stageLabel(stageSuggestion.stage)}</span>}
            {stageSuggestion.stage && stageSuggestion.tag && <span className="text-zinc-500"> · </span>}
            {stageSuggestion.tag && <span className="font-medium">Tag: {stageSuggestion.tag}</span>}
            {stageSuggestion.reason && <span className="text-zinc-500"> · {stageSuggestion.reason}</span>}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStageSuggestion(null)}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            >
              Dismiss
            </button>
            {stageSuggestion.tag && (
              <button type="button" onClick={onApplyTag} disabled={applying} className={chipClass}>
                Add tag
              </button>
            )}
            {stageSuggestion.stage && (
              <button
                type="button"
                onClick={onApplyStage}
                disabled={applying}
                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50"
              >
                {applying ? "Saving…" : "Apply stage"}
              </button>
            )}
          </div>
        </div>
      )}

      {outcomeStage && (
        <OutcomeDialog
          stage={outcomeStage}
          pending={applying}
          error={stageError}
          onCancel={() => {
            setOutcomeStage(null);
            setStageError(null);
          }}
          onSkip={(note) => void commitStage(outcomeStage, null, note)}
          onSave={(reason, note) => void commitStage(outcomeStage, reason, note)}
        />
      )}
      {quickError && <p className="text-xs font-medium text-red-600 dark:text-red-400">{quickError}</p>}
      {quickNote && <p className="text-xs text-zinc-500">{quickNote}</p>}
      {quickMatch && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900">
          <p className="text-sm text-zinc-800 dark:text-zinc-100">
            <span className="font-medium">{quickMatch.title}</span>
            {quickMatch.reason && <span className="text-zinc-500"> · {quickMatch.reason}</span>}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setQuickMatch(null)}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={onUseQuickReply}
              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white"
            >
              Insert
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
