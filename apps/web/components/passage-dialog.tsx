"use client";

import { citationLabel, type Citation } from "@/lib/citation";

export function PassageDialog({ citation, onClose }: { citation: Citation | null; onClose: () => void }) {
  if (!citation) return null;
  const passage = citation.passage || citation.quote;
  const index = citation.quote ? passage.indexOf(citation.quote) : -1;
  const unsure = citation.quote.includes("?");

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/40 p-4 sm:items-center" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="passage-title"
        className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-200 bg-white p-5 shadow-lg dark:border-zinc-800 dark:bg-[#131917]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="passage-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {citationLabel(citation)}
        </h2>
        {unsure && <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">Part of this was hard to read.</p>}
        {citation.image && (
          // The file route checks team membership before streaming the photo.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/knowledge/file/${citation.documentId}`}
            alt=""
            className="mt-3 max-h-64 w-full rounded-lg object-contain"
          />
        )}
        <p className="mt-3 text-sm leading-6 whitespace-pre-wrap text-zinc-700 dark:text-zinc-300">
          {index >= 0 ? (
            <>
              {passage.slice(0, index)}
              <mark className="rounded bg-amber-200 px-0.5 text-zinc-950 dark:bg-amber-400/80">{citation.quote}</mark>
              {passage.slice(index + citation.quote.length)}
            </>
          ) : (
            passage
          )}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300"
        >
          Close
        </button>
      </div>
    </div>
  );
}
