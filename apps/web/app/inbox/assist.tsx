"use client";

import { useState } from "react";
import { SparklesIcon } from "@/components/icons";
import { acceptFollowUp, suggestFollowUp, summarizeContact, type FollowUpSuggestion } from "./ai-actions";

export function AssistPanel({ contactId }: { contactId: string }) {
  const [summary, setSummary] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summarizing, setSummarizing] = useState(false);

  const [suggestion, setSuggestion] = useState<FollowUpSuggestion | null>(null);
  const [followUpNote, setFollowUpNote] = useState<string | null>(null);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [saving, setSaving] = useState(false);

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
          className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-200"
        >
          {summarizing ? "Summarizing…" : "Summarize"}
        </button>
        <button
          type="button"
          onClick={onSuggest}
          disabled={suggesting}
          className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-200"
        >
          {suggesting ? "Looking…" : "Suggest follow-up"}
        </button>
      </div>

      {summaryError && <p className="text-xs font-medium text-red-600 dark:text-red-400">{summaryError}</p>}
      {summary && (
        <p className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-sm leading-relaxed text-zinc-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-zinc-100">
          {summary}
        </p>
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
    </div>
  );
}
