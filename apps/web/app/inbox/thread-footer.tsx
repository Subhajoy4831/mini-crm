"use client";

import type { WaTemplate } from "@/lib/wa-template";
import { AssistPanel } from "./assist";
import { Composer, type QuickReply } from "./composer";
import { ReplyInsertProvider } from "./insert-reply";

export function ThreadFooter({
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
  return (
    <ReplyInsertProvider>
      <AssistPanel contactId={contactId} templates={templates} windowOpen={windowOpen} />
      <Composer
        contactId={contactId}
        contactName={contactName}
        templates={templates}
        waTemplates={waTemplates}
        windowOpen={windowOpen}
        openTemplate={openTemplate}
      />
    </ReplyInsertProvider>
  );
}
