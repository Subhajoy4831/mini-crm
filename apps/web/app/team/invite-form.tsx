"use client";

import { useActionState } from "react";
import { PlusIcon } from "@/components/icons";
import { inputClass, primaryButtonClass } from "@/components/ui";
import { inviteMember, type InviteState } from "./actions";

export function InviteForm() {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteMember, undefined);

  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2.5">
        <input
          name="email"
          type="email"
          placeholder="teammate@example.com"
          required
          className={`${inputClass} min-w-56 flex-1`}
        />
        <button disabled={pending} className={primaryButtonClass}>
          <PlusIcon className="h-4 w-4" />
          {pending ? "Inviting…" : "Invite"}
        </button>
      </div>
      {state?.error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{state.error}</p>}
      {state?.message && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          {state.message}
        </p>
      )}
    </form>
  );
}
