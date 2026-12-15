"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PassageDialog } from "@/components/passage-dialog";
import { inputClass, secondaryButtonClass } from "@/components/ui";
import type { Citation } from "@/lib/citation";
import { acceptSuggestion, skipSuggestion } from "./actions";

export type SuggestionItem = {
  id: string;
  question: string;
  answer: string;
  page: number;
  quote: string;
  documentName: string;
};

export function SuggestionList({ items }: { items: SuggestionItem[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<Citation | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (items.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
        Here are common questions and answers from your documents. Add as quick replies?
      </h2>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <SuggestionRow
            key={item.id}
            item={item}
            onOpen={setOpen}
            onError={setError}
            onDone={() => router.refresh()}
          />
        ))}
      </ul>
      {error && <p className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}
      <PassageDialog citation={open} onClose={() => setOpen(null)} />
    </section>
  );
}

function SuggestionRow({
  item,
  onOpen,
  onError,
  onDone,
}: {
  item: SuggestionItem;
  onOpen: (citation: Citation) => void;
  onError: (message: string | null) => void;
  onDone: () => void;
}) {
  const [question, setQuestion] = useState(item.question);
  const [answer, setAnswer] = useState(item.answer);
  const [pending, setPending] = useState(false);

  async function onAccept() {
    setPending(true);
    onError(null);
    const result = await acceptSuggestion(item.id, question, answer);
    setPending(false);
    if (result.error) {
      onError(result.error);
      return;
    }
    onDone();
  }

  async function onSkip() {
    setPending(true);
    await skipSuggestion(item.id);
    setPending(false);
    onDone();
  }

  const citation: Citation = {
    documentId: "",
    name: item.documentName,
    page: item.page,
    quote: item.quote,
    passage: item.quote,
    expired: false,
    image: false,
  };

  return (
    <li className="rounded-xl border border-zinc-200/80 p-4 dark:border-zinc-800">
      <input value={question} onChange={(event) => setQuestion(event.target.value)} className={`${inputClass} w-full`} aria-label="Question" />
      <textarea value={answer} onChange={(event) => setAnswer(event.target.value)} rows={3} className={`${inputClass} mt-2 w-full`} aria-label="Answer" />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onOpen(citation)} className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">
          {item.documentName} · p.{item.page}
        </button>
        <button type="button" disabled={pending} onClick={onAccept} className={secondaryButtonClass}>
          Add as quick reply
        </button>
        <button type="button" disabled={pending} onClick={onSkip} className="text-xs font-medium text-zinc-500 hover:underline">
          Skip
        </button>
      </div>
    </li>
  );
}
