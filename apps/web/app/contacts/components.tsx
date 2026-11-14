"use client";

import { useActionState } from "react";
import { createContact, updateDetails, type FormState } from "./actions";

const input =
  "rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";
const primary =
  "rounded bg-black px-4 py-2 text-white disabled:opacity-50 dark:bg-white dark:text-black";

// A <select> that submits its form as soon as the value changes.
export function AutoSubmitSelect(props: React.ComponentProps<"select">) {
  return (
    <select
      {...props}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className={props.className ?? input}
    />
  );
}

export function NewContactForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createContact, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <input name="name" placeholder="Name" className={`${input} flex-1 min-w-32`} />
        <input name="phone" placeholder="+91 98765 43210" required className={`${input} flex-1 min-w-40`} />
        <button disabled={pending} className={primary}>
          Add contact
        </button>
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}

export function DetailsForm({ id, name, phone }: { id: string; name: string; phone: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateDetails, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-2">
        <input name="name" defaultValue={name} placeholder="Name" className={`${input} flex-1 min-w-32`} />
        <input name="phone" defaultValue={`+${phone}`} required className={`${input} flex-1 min-w-40`} />
        <button disabled={pending} className={primary}>
          Save
        </button>
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
