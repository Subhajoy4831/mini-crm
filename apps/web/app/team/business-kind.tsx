"use client";

import { useActionState } from "react";
import { inputClass, secondaryButtonClass } from "@/components/ui";
import { saveBusinessKind, type InviteState } from "./actions";

export function BusinessKindForm({ initial }: { initial: string }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(saveBusinessKind, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <label htmlFor="business_kind" className="text-sm text-zinc-700 dark:text-zinc-300">
        What kind of business is this? A short label, such as real estate or weekend coaching.
        <input id="business_kind" name="business_kind" defaultValue={initial} maxLength={80} className={`${inputClass} mt-1 w-full`} />
      </label>
      <button disabled={pending} className={`${secondaryButtonClass} self-start`}>
        {pending ? "Saving…" : "Save"}
      </button>
      {state?.error && <p className="text-sm font-medium text-red-600 dark:text-red-400">{state.error}</p>}
      {state?.message && <p className="text-sm text-emerald-700 dark:text-emerald-300">{state.message}</p>}
    </form>
  );
}
