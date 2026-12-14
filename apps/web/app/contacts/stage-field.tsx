"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { OutcomeDialog } from "@/components/outcome-dialog";
import { STAGES, stageLabel } from "@/lib/contacts";
import { saveStage } from "./actions";

export function StageField({
  contactId,
  stage,
  source = "hand",
  id,
  ariaLabel,
  className,
}: {
  contactId: string;
  stage: string;
  source?: "hand" | "ai";
  id?: string;
  ariaLabel?: string;
  className: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(stage);
  const [pendingStage, setPendingStage] = useState<"won" | "lost" | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function commit(next: string, reason: string | null, note: string | null) {
    setPending(true);
    setError(null);
    const result = await saveStage(contactId, next, source, reason, note);
    setPending(false);
    if (result.error) {
      setError(result.error);
      setValue(stage);
      return;
    }
    setValue(next);
    setPendingStage(null);
    router.refresh();
  }

  return (
    <>
      <select
        id={id}
        aria-label={ariaLabel ?? `Stage: ${stageLabel(value)}`}
        value={value}
        disabled={pending}
        className={className}
        onChange={(event) => {
          const next = event.target.value;
          setValue(next);
          if (next === stage) return;
          if (next === "won" || next === "lost") {
            setError(null);
            setPendingStage(next);
            return;
          }
          void commit(next, null, null);
        }}
      >
        {STAGES.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
      {error && !pendingStage && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
      {pendingStage && (
        <OutcomeDialog
          stage={pendingStage}
          pending={pending}
          error={error}
          onCancel={() => {
            setPendingStage(null);
            setValue(stage);
            setError(null);
          }}
          onSkip={(note) => void commit(pendingStage, null, note)}
          onSave={(reason, note) => void commit(pendingStage, reason, note)}
        />
      )}
    </>
  );
}
