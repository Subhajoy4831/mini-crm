"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { acceptFollowUp, takeLead, type DayItem } from "./ai-actions";
import {
  advanceGuide,
  doneSentence,
  readGuide,
  readLastChange,
  stepSentence,
  type GuideChange,
} from "@/lib/guide";
import { primaryButtonClass } from "@/components/ui";

export function GuideBanner({ contactId, windowOpen }: { contactId: string; windowOpen: boolean }) {
  const [step, setStep] = useState<DayItem | null>(null);
  const [handoff, setHandoff] = useState<GuideChange | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  useEffect(() => {
    function sync() {
      const change = readLastChange();
      if (change?.leftId === contactId) {
        setHandoff(change);
        setStep(null);
        return;
      }
      setHandoff(null);
      const current = readGuide()?.items[0] ?? null;
      setStep(current?.contact_id === contactId ? current : null);
    }
    sync();
    window.addEventListener("mini-crm-guide", sync);
    return () => window.removeEventListener("mini-crm-guide", sync);
  }, [contactId]);

  async function onRemind(item: DayItem) {
    if (!item.due_at || !item.note) return;
    setBusy(true);
    setError(null);
    const result = await acceptFollowUp(item.contact_id, item.due_at, item.note);
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    advanceGuide(item.contact_id, "saved");
    router.refresh();
  }

  async function onTake(item: DayItem) {
    setBusy(true);
    setError(null);
    const result = await takeLead(item.contact_id);
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    advanceGuide(item.contact_id, "saved");
    router.refresh();
  }

  if (!step && !handoff) return null;

  return (
    <div className="border-b border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
      {step && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium">Start with {step.name}.</p>
            <p className="mt-0.5 text-emerald-900/80 dark:text-emerald-100/80">{stepSentence(step)}</p>
            <p className="mt-0.5 text-xs text-emerald-900/70 dark:text-emerald-100/70">{step.why}</p>
            {step.action === "reply" && (
              <p className="mt-1 text-xs text-emerald-900/70 dark:text-emerald-100/70">
                {windowOpen
                  ? "Write the reply below. A draft can fill the box. Nothing goes out until you send."
                  : "The reply window is closed. Pick an approved template below. Nothing goes out until you send."}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => advanceGuide(step.contact_id, "skipped")}
              className="text-xs font-medium text-emerald-900/70 hover:text-emerald-950 dark:text-emerald-100/70 dark:hover:text-emerald-50"
            >
              Not now
            </button>
            {step.action === "remind" && (
              <button
                type="button"
                onClick={() => onRemind(step)}
                disabled={busy}
                className={`${primaryButtonClass} px-2.5 py-1 text-xs`}
              >
                {busy ? "Saving…" : "Save reminder"}
              </button>
            )}
            {step.action === "assign" && (
              <button
                type="button"
                onClick={() => onTake(step)}
                disabled={busy}
                className={`${primaryButtonClass} px-2.5 py-1 text-xs`}
              >
                {busy ? "Saving…" : "Take this lead"}
              </button>
            )}
          </div>
        </div>
      )}
      {handoff && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>{doneSentence(handoff.reason, handoff.next)}</p>
          {handoff.next?.action === "reply" ? (
            <Link href={`/inbox/${handoff.next.contact_id}`} className={`${primaryButtonClass} px-2.5 py-1 text-xs`}>
              Open {handoff.next.name}
            </Link>
          ) : (
            <Link href="/" className={`${primaryButtonClass} px-2.5 py-1 text-xs`}>
              {handoff.next ? "Continue on the list" : "Back to the list"}
            </Link>
          )}
        </div>
      )}
      {error && <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
