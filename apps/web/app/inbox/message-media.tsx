"use client";

import { useState } from "react";
import { readCustomerFile, type ReadingResult } from "./ai-actions";
import { FileSuggestions } from "./file-suggestions";

export function MessageMedia({
  messageId,
  contactId,
  kind,
  filename,
  outbound,
}: {
  messageId: string;
  contactId: string;
  kind: string | null;
  filename: string | null;
  outbound: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [reading, setReading] = useState<ReadingResult | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [readingNow, setReadingNow] = useState(false);
  const src = `/api/media/${messageId}`;
  const quiet = outbound ? "text-emerald-50" : "text-zinc-500 dark:text-zinc-400";
  const canRead = kind !== "video";

  async function onRead() {
    setReadingNow(true);
    setReadError(null);
    const result = await readCustomerFile(messageId);
    setReadingNow(false);
    if (result.error || !result.reading) {
      setReading(null);
      setReadError(result.error ?? "Could not read that file.");
      return;
    }
    setReading(result);
  }

  if (failed) {
    return <p className={`text-xs ${quiet}`}>This file could not be opened.</p>;
  }

  let preview = (
    <a
      href={src}
      className={`text-sm font-medium underline ${outbound ? "text-white" : "text-emerald-700 dark:text-emerald-300"}`}
    >
      Open {filename || "file"}
    </a>
  );

  if (kind === "image" || kind === "sticker") {
    preview = (
      // The bytes come from a signed-in request. next/image would fetch them without that session.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={filename || "Photo from the customer"}
        loading="lazy"
        onError={() => setFailed(true)}
        className="max-h-72 max-w-full rounded-xl object-contain"
      />
    );
  } else if (kind === "video") {
    preview = (
      <video
        src={src}
        controls
        playsInline
        onError={() => setFailed(true)}
        aria-label="Video from the customer"
        className="max-h-72 max-w-full rounded-xl"
      />
    );
  } else if (kind === "audio") {
    preview = <audio src={src} controls onError={() => setFailed(true)} aria-label="Voice note" className="w-full max-w-xs" />;
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {preview}
      {canRead && (
        <button
          type="button"
          onClick={onRead}
          disabled={readingNow}
          className={`text-xs font-medium underline disabled:opacity-60 ${
            outbound ? "text-white" : "text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {readingNow ? "Reading…" : "Read"}
        </button>
      )}
      {readError && <p className={`text-xs font-medium ${outbound ? "text-emerald-50" : "text-red-600"}`}>{readError}</p>}
      {reading?.reading && <FileSuggestions contactId={contactId} messageId={messageId} initial={reading} />}
    </div>
  );
}
