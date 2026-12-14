"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SparklesIcon } from "@/components/icons";
import { Avatar, cardClass, primaryButtonClass } from "@/components/ui";
import { acceptFollowUp, dayPlan, takeLead, type DayItem } from "./inbox/ai-actions";
import { advanceGuide, doneSentence, readGuide, readLastChange, stepSentence, writeGuide } from "@/lib/guide";

export function DayAgent({ closedIds }: { closedIds: string[] }) {
  const [items, setItems] = useState<DayItem[] | null>(null);
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showRest, setShowRest] = useState(false);
  const router = useRouter();

  useEffect(() => {
    function sync() {
      const stored = readGuide();
      setItems(stored ? stored.items : null);
      setEmpty(stored?.empty ?? false);
      const change = readLastChange();
      setStatus(change && change.reason !== "skipped" ? doneSentence(change.reason, change.next) : null);
    }
    sync();
    window.addEventListener("mini-crm-guide", sync);
    return () => window.removeEventListener("mini-crm-guide", sync);
  }, []);

  async function onAsk() {
    setPending(true);
    setError(null);
    setStatus(null);
    setShowRest(false);
    const result = await dayPlan();
    setPending(false);
    if (result.error || !result.items) {
      setError(result.error ?? "Could not read today's list.");
      return;
    }
    writeGuide(result.items, result.items.length === 0);
  }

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

  const first = items?.[0];
  const rest = items?.slice(1) ?? [];

  return (
    <section className={`${cardClass} p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Start here</h2>
          <p className="mt-1 text-xs text-zinc-500">
            One person at a time. The same note follows you into the chat. Nothing is sent until you send it.
          </p>
        </div>
        <button
          type="button"
          onClick={onAsk}
          disabled={pending}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/50"
        >
          <SparklesIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          {pending ? "Looking…" : first ? "Look again" : "Guide me"}
        </button>
      </div>
      {error && <p className="mt-3 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
      {status && <p className="mt-3 text-sm text-zinc-700 dark:text-zinc-200">{status}</p>}
      {empty && <p className="mt-3 text-sm text-zinc-500">Nothing is due, waiting, unassigned, or gone quiet.</p>}
      {items && items.length === 0 && !empty && (
        <p className="mt-3 text-sm text-zinc-500">That&apos;s the list. The queues below are still there.</p>
      )}
      {first && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
          <div className="flex items-start gap-3">
            <Avatar label={first.name} size="sm" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Start with {first.name}.</p>
              <p className="mt-1 text-sm text-zinc-800 dark:text-zinc-200">{stepSentence(first)}</p>
              <p className="mt-1 text-xs leading-5 text-zinc-500">{first.why}</p>
              {first.action === "reply" && closedIds.includes(first.contact_id) && (
                <p className="mt-1 text-xs leading-5 text-zinc-500">
                  Their reply window is closed, so this opens an approved template.
                </p>
              )}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {first.action === "reply" && (
              <Link
                href={
                  closedIds.includes(first.contact_id)
                    ? `/inbox/${first.contact_id}?template=1`
                    : `/inbox/${first.contact_id}`
                }
                className={`${primaryButtonClass} px-2.5 py-1 text-xs`}
              >
                {closedIds.includes(first.contact_id) ? "Send a template" : "Open chat"}
              </Link>
            )}
            {first.action === "remind" && (
              <button
                type="button"
                onClick={() => onRemind(first)}
                disabled={busy}
                className={`${primaryButtonClass} px-2.5 py-1 text-xs`}
              >
                {busy ? "Saving…" : "Save reminder"}
              </button>
            )}
            {first.action === "assign" && (
              <button
                type="button"
                onClick={() => onTake(first)}
                disabled={busy}
                className={`${primaryButtonClass} px-2.5 py-1 text-xs`}
              >
                {busy ? "Saving…" : "Take this lead"}
              </button>
            )}
            {first.action !== "reply" && (
              <Link
                href={
                  closedIds.includes(first.contact_id)
                    ? `/inbox/${first.contact_id}?template=1`
                    : `/inbox/${first.contact_id}`
                }
                className="text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100"
              >
                Open chat
              </Link>
            )}
            <button
              type="button"
              onClick={() => advanceGuide(first.contact_id, "skipped")}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            >
              Not now
            </button>
          </div>
          {rest.length > 0 && (
            <div className="mt-3 border-t border-emerald-200/80 pt-3 dark:border-emerald-900">
              <button
                type="button"
                onClick={() => setShowRest((open) => !open)}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              >
                {showRest ? "Hide who is after" : `${rest.length} after this`}
              </button>
              {showRest && (
                <ol className="mt-2 space-y-1">
                  {rest.map((item, index) => (
                    <li key={item.contact_id} className="text-xs text-zinc-500">
                      {index + 2}. {item.name} — {item.why}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
