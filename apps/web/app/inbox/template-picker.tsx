"use client";

import { useActionState, useEffect, useState } from "react";
import { SendIcon } from "@/components/icons";
import { inputClass, primaryButtonClass } from "@/components/ui";
import { advanceGuide } from "@/lib/guide";
import { initialValues, previewParts, type WaTemplate } from "@/lib/wa-template";
import { sendTemplate, type SendState } from "./actions";

export function TemplatePicker({
  contactId,
  contactName,
  templates,
  windowOpen,
  focus,
}: {
  contactId: string;
  contactName: string | null;
  templates: WaTemplate[];
  windowOpen: boolean;
  focus: boolean;
}) {
  const [selectedId, setSelectedId] = useState(templates[0]?.id ?? "");
  const selected = templates.find((item) => item.id === selectedId) ?? templates[0];
  const [values, setValues] = useState<string[]>(() => initialValues(selected, contactName));
  const [state, action, pending] = useActionState<SendState, FormData>(
    async (prev, formData) => {
      const result = await sendTemplate(prev, formData);
      if (result?.ok) advanceGuide(contactId, "sent");
      return result;
    },
    undefined,
  );

  useEffect(() => {
    if (windowOpen && !focus) return;
    document.getElementById("template-picker")?.scrollIntoView({ block: "nearest" });
  }, [windowOpen, focus]);

  function onSelect(id: string) {
    const next = templates.find((item) => item.id === id);
    setSelectedId(id);
    setValues(initialValues(next, contactName));
  }

  const preview = selected ? previewParts(selected, values) : null;
  const ready = Boolean(selected) && values.every((value) => value.trim());

  return (
    <div id="template-picker" className="flex flex-col gap-3">
      {!windowOpen && (
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          It&apos;s been more than 24 hours since they last wrote. Send an approved template to restart the chat.
        </p>
      )}
      {templates.length === 0 ? (
        <p className="text-sm text-zinc-500">
          No approved templates yet. The owner syncs them on the Team page. Templates are created in WhatsApp Manager.
        </p>
      ) : (
        <form action={action} className="flex flex-col gap-3">
          <input type="hidden" name="contact_id" value={contactId} />
          <input type="hidden" name="name" value={selected?.name ?? ""} />
          <input type="hidden" name="language" value={selected?.language ?? ""} />
          <input type="hidden" name="values" value={JSON.stringify(values)} />
          <label className="flex flex-col gap-1 text-xs font-medium text-zinc-500">
            Template
            <select
              aria-label="Template"
              value={selected?.id ?? ""}
              onChange={(event) => onSelect(event.target.value)}
              className={inputClass}
            >
              {templates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name} · {template.language}
                </option>
              ))}
            </select>
          </label>
          {selected && selected.variables.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {selected.variables.map((variable, index) => (
                <label key={`${variable.component}-${variable.name}-${index}`} className="flex flex-col gap-1 text-xs font-medium text-zinc-500">
                  {variable.named ? variable.name : `Blank ${index + 1}`}
                  <input
                    value={values[index] ?? ""}
                    onChange={(event) => {
                      const next = [...values];
                      next[index] = event.target.value;
                      setValues(next);
                    }}
                    className={inputClass}
                  />
                </label>
              ))}
            </div>
          )}
          {preview && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
              <p className="mb-1 text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">Preview</p>
              {preview.header && <p className="font-medium whitespace-pre-wrap">{preview.header}</p>}
              <p className="whitespace-pre-wrap">{preview.body}</p>
              {preview.footer && <p className="mt-1 text-xs whitespace-pre-wrap text-zinc-500">{preview.footer}</p>}
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            {state?.error ? (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{state.error}</p>
            ) : (
              <p className="text-xs text-zinc-400">Nothing is sent until you send this template.</p>
            )}
            <button disabled={pending || !ready} className={primaryButtonClass}>
              <SendIcon className="h-3.5 w-3.5" />
              {pending ? "Sending…" : "Send template"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
