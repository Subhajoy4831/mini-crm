"use client";

import { useActionState } from "react";
import { PlusIcon } from "@/components/icons";
import { inputClass, primaryButtonClass } from "@/components/ui";
import { createTemplate, type TemplateState } from "./actions";

export function TemplateForm() {
  const [state, action, pending] = useActionState<TemplateState, FormData>(createTemplate, undefined);

  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-zinc-500">Title</span>
        <input name="title" required placeholder="e.g. Store hours, Pricing, Follow-up" className={inputClass} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-zinc-500">Message body</span>
        <textarea name="body" required rows={4} placeholder="Message to insert into the WhatsApp composer…" className={inputClass} />
      </label>
      <div className="flex items-center justify-between gap-2">
        {state?.error ? (
          <p className="text-xs font-medium text-red-600 dark:text-red-400">{state.error}</p>
        ) : (
          <span />
        )}
        <button disabled={pending} className={primaryButtonClass}>
          <PlusIcon className="h-4 w-4" />
          {pending ? "Saving…" : "Save quick reply"}
        </button>
      </div>
    </form>
  );
}
