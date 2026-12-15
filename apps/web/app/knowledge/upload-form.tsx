"use client";

import { useActionState } from "react";
import { inputClass, primaryButtonClass } from "@/components/ui";
import { uploadKnowledge, type UploadState } from "./actions";

export function UploadForm({ replaceId, label }: { replaceId?: string; label?: string }) {
  const [state, action, pending] = useActionState<UploadState, FormData>(uploadKnowledge, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      {replaceId && <input type="hidden" name="replace_id" value={replaceId} />}
      <label className="text-sm text-zinc-700 dark:text-zinc-300">
        {label ?? "PDF, Word, photo, or text. 10 MB."}
        <input name="file" type="file" required accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,.gif,image/*,application/pdf,text/plain" className="mt-1 block w-full text-sm" />
      </label>
      <label className="text-sm text-zinc-700 dark:text-zinc-300">
        Valid until (optional)
        <input name="valid_until" type="date" className={`${inputClass} mt-1 block`} />
      </label>
      <button disabled={pending} className={primaryButtonClass}>
        {pending ? "Reading…" : replaceId ? "Replace" : "Upload"}
      </button>
      {state?.error && <p className="text-sm font-medium text-red-600 dark:text-red-400">{state.error}</p>}
      {state?.message && <p className="text-sm text-emerald-700 dark:text-emerald-300">{state.message}</p>}
    </form>
  );
}
