"use client";

import { useActionState } from "react";
import { PlusIcon } from "@/components/icons";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { createContact, importContacts, updateDetails, type FormState, type ImportState } from "./actions";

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

export function ImportContacts() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importContacts, undefined);
  const problems = state?.problems ?? [];
  const shown = problems.slice(0, 8);
  const summary = importSummary(state);
  return (
    <form action={action} className="flex flex-col gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
      <p className="text-xs text-zinc-500">
        Columns: name, phone, stage, assignee, tags. The phone includes the country code. Tags are separated
        with semicolons. A number already on the team is left as it is. Export downloads the whole team.
      </p>
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="file"
          name="file"
          accept=".csv,text/csv"
          required
          aria-label="CSV file"
          className="max-w-full text-xs text-zinc-600 file:mr-3 file:rounded-lg file:border file:border-zinc-200 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-zinc-700 dark:text-zinc-300 dark:file:border-zinc-700 dark:file:bg-zinc-900 dark:file:text-zinc-200"
        />
        <button disabled={pending} className={secondaryButtonClass}>
          {pending ? "Importing…" : "Import CSV"}
        </button>
        {/* A client route change would try to render the file as a page. This downloads it. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/contacts/export" className={secondaryButtonClass}>
          Export CSV
        </a>
      </div>
      {state?.error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{state.error}</p>}
      {summary && <p className="text-xs text-zinc-600 dark:text-zinc-300">{summary}</p>}
      {shown.length > 0 && (
        <ul className="space-y-0.5 text-xs text-red-600 dark:text-red-400">
          {shown.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
          {problems.length > shown.length && <li>And {problems.length - shown.length} more.</li>}
        </ul>
      )}
    </form>
  );
}

function importSummary(state: ImportState): string | null {
  if (!state || state.error || (state.added === undefined && state.skipped === undefined)) return null;
  const parts: string[] = [];
  if (state.added) parts.push(`Added ${state.added}.`);
  else parts.push("No new contacts.");
  if (state.skipped) parts.push(`Skipped ${state.skipped} already on the team.`);
  return parts.join(" ");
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
