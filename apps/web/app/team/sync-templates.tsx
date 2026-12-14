"use client";

import { useActionState } from "react";
import { syncTemplates, type SyncState } from "./actions";

export function SyncTemplates() {
  const [state, action, pending] = useActionState<SyncState, FormData>(syncTemplates, undefined);
  return (
    <form action={action} className="flex flex-col items-start gap-2">
      <button
        disabled={pending}
        className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/50"
      >
        {pending ? "Syncing…" : "Sync templates"}
      </button>
      {state?.error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{state.error}</p>}
      {state?.message && <p className="text-xs text-zinc-600 dark:text-zinc-300">{state.message}</p>}
    </form>
  );
}
