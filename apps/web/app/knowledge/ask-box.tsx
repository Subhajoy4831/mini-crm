"use client";

import { useState } from "react";
import { PassageDialog } from "@/components/passage-dialog";
import { inputClass, secondaryButtonClass } from "@/components/ui";
import { citationLabel, type Citation } from "@/lib/citation";
import { askKnowledge } from "./actions";

export function AskBox() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState<Citation | null>(null);

  async function onAsk(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await askKnowledge(question);
    setPending(false);
    if (result.error || !result.answer) {
      setAnswer(null);
      setCitations([]);
      setError(result.error ?? "No answer came back.");
      return;
    }
    setAnswer(result.answer);
    setCitations(result.citations ?? []);
  }

  return (
    <form onSubmit={onAsk} className="flex flex-col gap-3">
      <label className="text-sm font-medium text-zinc-800 dark:text-zinc-200" htmlFor="knowledge-question">
        Ask the knowledge base
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="knowledge-question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="What's the refund policy for the weekend batch?"
          className={`${inputClass} min-w-0 flex-1`}
        />
        <button type="submit" disabled={pending || question.trim().length < 2} className={secondaryButtonClass}>
          {pending ? "Looking…" : "Ask"}
        </button>
      </div>
      {error && <p className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}
      {answer && (
        <div>
          <p className="text-sm leading-6 whitespace-pre-wrap text-zinc-800 dark:text-zinc-200">{renderAnswer(answer)}</p>
          {citations.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {citations.map((citation) => (
                <button
                  key={`${citation.documentId}-${citation.page}-${citation.quote.slice(0, 24)}`}
                  type="button"
                  onClick={() => setOpen(citation)}
                  className="rounded-full border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 hover:border-emerald-300 hover:text-emerald-800 dark:border-zinc-700 dark:text-zinc-300 dark:hover:text-emerald-200"
                >
                  {citationLabel(citation)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <PassageDialog citation={open} onClose={() => setOpen(null)} />
    </form>
  );
}

function renderAnswer(answer: string) {
  const parts = answer.split(/(\[[^\[\]:]+: not in your documents\])/g);
  return parts.map((part, index) =>
    part.startsWith("[") && part.endsWith(": not in your documents]") ? (
      <mark key={index} className="rounded bg-amber-100 px-1 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
        {part}
      </mark>
    ) : (
      <span key={index}>{part}</span>
    ),
  );
}
