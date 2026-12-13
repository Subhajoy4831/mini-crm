"use client";

import { AssistPanel } from "./assist";
import { Composer, type QuickReply } from "./composer";
import { ReplyInsertProvider } from "./insert-reply";

export function ThreadFooter({
  contactId,
  templates,
}: {
  contactId: string;
  templates: QuickReply[];
}) {
  return (
    <ReplyInsertProvider>
      <AssistPanel contactId={contactId} templates={templates} />
      <Composer contactId={contactId} templates={templates} />
    </ReplyInsertProvider>
  );
}
