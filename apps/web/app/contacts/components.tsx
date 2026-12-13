"use client";

import { useActionState } from "react";
import { PlusIcon } from "@/components/icons";
import { inputClass, primaryButtonClass } from "@/components/ui";
import { createContact, updateDetails, type FormState } from "./actions";

// A <select> that submits its form as soon as the value changes.
export function AutoSubmitSelect(props: React.ComponentProps<"select">) {
  return (
    <select
      {...props}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className={props.className ?? inputClass}
    />
  );
}

export function NewContactForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createContact, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2.5">
        <input name="name" placeholder="Contact name" className={`${inputClass} min-w-36 flex-1`} />
        <input
          name="phone"
          placeholder="Phone (+91 98765 43210)"
          required
          className={`${inputClass} min-w-44 flex-1`}
        />
        <button disabled={pending} className={primaryButtonClass}>
          <PlusIcon className="h-4 w-4" />
          {pending ? "Adding…" : "Add contact"}
        </button>
      </div>
      {state?.error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{state.error}</p>}
    </form>
  );
}

export function DetailsForm({ id, name, phone }: { id: string; name: string; phone: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateDetails, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-zinc-500">Name</span>
          <input name="name" defaultValue={name} placeholder="Contact name" className={inputClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-zinc-500">Phone</span>
          <input name="phone" defaultValue={`+${phone}`} required className={inputClass} />
        </label>
      </div>
      <div className="flex items-center justify-between gap-3">
        {state?.error ? (
          <p className="text-xs font-medium text-red-600 dark:text-red-400">{state.error}</p>
        ) : (
          <span />
        )}
        <button disabled={pending} className={primaryButtonClass}>
          {pending ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
