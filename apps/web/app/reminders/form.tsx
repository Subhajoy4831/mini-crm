"use client";

import { useActionState } from "react";
import { PlusIcon } from "@/components/icons";
import { inputClass, primaryButtonClass } from "@/components/ui";
import { createReminder, type ReminderState } from "./actions";
import type { Member } from "@/lib/contacts";

export function ReminderForm({
  contactId,
  members,
  currentUserId,
}: {
  contactId: string;
  members: Member[];
  currentUserId: string;
}) {
  const [state, action, pending] = useActionState<ReminderState, FormData>(createReminder, undefined);

  return (
    <form action={action} className="flex flex-col gap-2.5">
      <input type="hidden" name="contact_id" value={contactId} />
      <div className="grid gap-2.5 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-zinc-500">Due date & time</span>
          <input name="due_at" type="datetime-local" required className={inputClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-zinc-500">Assign reminder</span>
          <select name="assignee_id" defaultValue={currentUserId} className={inputClass}>
            {members.map((member) => (
              <option key={member.user_id} value={member.user_id}>
                {member.email}
                {member.user_id === currentUserId ? " (you)" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <input name="note" placeholder="What to follow up on (optional)" className={inputClass} />
      <div className="flex items-center justify-between gap-2">
        {state?.error ? (
          <p className="text-xs font-medium text-red-600 dark:text-red-400">{state.error}</p>
        ) : (
          <span />
        )}
        <button disabled={pending} className={primaryButtonClass}>
          <PlusIcon className="h-4 w-4" />
          {pending ? "Adding…" : "Add reminder"}
        </button>
      </div>
    </form>
  );
}
