"use client";

import { useEffect, useId, useRef, useState } from "react";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { reasonsFor } from "@/lib/history";

export function OutcomeDialog({
  stage,
  pending,
  error,
  onSave,
  onSkip,
  onCancel,
}: {
  stage: "won" | "lost";
  pending: boolean;
  error?: string | null;
  onSave: (reason: string, note: string) => void;
  onSkip: (note: string) => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const reasons = reasonsFor(stage);

  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
      onMouseDown={onCancel}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") onCancel();
        }}
        className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-5 shadow-lg outline-none dark:border-zinc-700 dark:bg-[#141a17]"
      >
        <h2 id={titleId} className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Why {stage === "won" ? "Won" : "Lost"}?
        </h2>
        <fieldset className="mt-3 flex flex-col gap-2">
          <legend className="sr-only">Reason</legend>
          {reasons.map((item) => (
            <label key={item.value} className="flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-100">
              <input
                type="radio"
                name="outcome-reason"
                value={item.value}
                checked={reason === item.value}
                onChange={() => setReason(item.value)}
              />
              {item.label}
            </label>
          ))}
        </fieldset>
        <label className="mt-3 flex flex-col gap-1 text-xs font-medium text-zinc-500">
          Optional note
          <input
            value={note}
            maxLength={200}
            onChange={(event) => setNote(event.target.value)}
            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-sm font-normal text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>
        {error && <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
        <div className="mt-4 flex items-center justify-end gap-2">
          <button type="button" onClick={() => onSkip(note)} disabled={pending} className={secondaryButtonClass}>
            Skip
          </button>
          <button
            type="button"
            onClick={() => onSave(reason, note)}
            disabled={pending || !reason}
            className={primaryButtonClass}
          >
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
