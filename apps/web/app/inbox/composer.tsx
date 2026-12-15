"use client";

import { useActionState, useRef, useState } from "react";
import { useRegisterInsert } from "./insert-reply";
import { BoltIcon, SendIcon, SparklesIcon } from "@/components/icons";
import { PassageDialog } from "@/components/passage-dialog";
import { inputClass, primaryButtonClass } from "@/components/ui";
import { citationLabel, type Citation } from "@/lib/citation";
import { draftReply } from "./ai-actions";
import { sendReply, type SendState } from "./actions";
import { advanceGuide } from "@/lib/guide";
import type { WaTemplate } from "@/lib/wa-template";
import { TemplatePicker } from "./template-picker";

export type QuickReply = { id: string; title: string; body: string };

export function Composer({
  contactId,
  contactName,
  templates,
  waTemplates,
  windowOpen,
  openTemplate,
}: {
  contactId: string;
  contactName: string | null;
  templates: QuickReply[];
  waTemplates: WaTemplate[];
  windowOpen: boolean;
  openTemplate: boolean;
}) {
  const [body, setBody] = useState("");
  const [showTemplate, setShowTemplate] = useState(openTemplate || !windowOpen);
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [openCitation, setOpenCitation] = useState<Citation | null>(null);
  const [state, action, pending] = useActionState<SendState, FormData>(
    async (prev, formData) => {
      const result = await sendReply(prev, formData);
      if (result?.ok) {
        setBody("");
        advanceGuide(contactId, "sent");
      }
      return result;
    },
    undefined,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useRegisterInsert(setBody);

  async function onDraft() {
    setDrafting(true);
    setDraftError(null);
    const result = await draftReply(contactId);
    setDrafting(false);
    if (result.error || !result.draft) {
      setCitations([]);
      setDraftError(result.error ?? "Could not draft a reply.");
      return;
    }
    setBody(result.draft);
    setCitations(result.citations ?? []);
  }

  return (
    <div className="flex flex-col gap-2.5 border-t border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-[#101513]">
      {(showTemplate || !windowOpen) && (
        <TemplatePicker
          contactId={contactId}
          contactName={contactName}
          templates={waTemplates}
          windowOpen={windowOpen}
          focus={openTemplate || !windowOpen}
        />
      )}
      {windowOpen && (
    <form ref={formRef} action={action} className="flex flex-col gap-2.5">
      <input type="hidden" name="contact_id" value={contactId} />
      {templates.length > 0 && (
        <div className="flex items-center gap-2">
          <BoltIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          <select
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-700 transition focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            defaultValue=""
            aria-label="Insert a quick reply"
            onChange={(event) => {
              const template = templates.find((item) => item.id === event.target.value);
              if (template) setBody(template.body);
              event.target.value = "";
            }}
          >
            <option value="">Insert quick reply…</option>
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.title}
              </option>
            ))}
          </select>
        </div>
      )}
      <textarea
        name="body"
        rows={3}
        required
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && body.trim() && !pending) {
            event.preventDefault();
            formRef.current?.requestSubmit();
          }
        }}
        placeholder="Write a WhatsApp reply… (Ctrl+Enter to send)"
        className={`${inputClass} resize-none`}
      />
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col items-start gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onDraft}
              disabled={drafting || pending}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-200"
            >
              <SparklesIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              {drafting ? "Drafting…" : "Draft reply"}
            </button>
            <button
              type="button"
              onClick={() => setShowTemplate((open) => !open)}
              className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 dark:border-zinc-700 dark:text-zinc-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-200"
            >
              {showTemplate ? "Hide template" : "Template"}
            </button>
          </div>
          {citations.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {citations.map((citation) => (
                <button
                  key={`${citation.documentId}-${citation.page}-${citation.quote.slice(0, 20)}`}
                  type="button"
                  onClick={() => setOpenCitation(citation)}
                  className="rounded-full border border-zinc-200 px-2 py-0.5 text-left text-[11px] font-medium text-zinc-600 hover:border-emerald-300 hover:text-emerald-800 dark:border-zinc-700 dark:text-zinc-300 dark:hover:text-emerald-200"
                >
                  {citationLabel(citation)}
                </button>
              ))}
            </div>
          )}
          {draftError ? (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">{draftError}</p>
          ) : state?.error ? (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">{state.error}</p>
          ) : (
            <span className="text-xs text-zinc-400">Edit the draft, then send. Nothing is sent until you do.</span>
          )}
        </div>
        <button disabled={pending || drafting || !body.trim()} className={primaryButtonClass}>
          <SendIcon className="h-3.5 w-3.5" />
          {pending ? "Sending…" : "Send"}
        </button>
      </div>
    </form>
      )}
      <PassageDialog citation={openCitation} onClose={() => setOpenCitation(null)} />
    </div>
  );
}
