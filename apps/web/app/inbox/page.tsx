import { InboxIcon } from "@/components/icons";

export const instant = false;

export default function InboxIndexPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-900">
        <InboxIcon className="h-6 w-6" />
      </div>
      <div>
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Shared team inbox</h2>
        <p className="mt-1 max-w-xs text-sm text-zinc-500">
          Pick a conversation on the left to read customer messages, see team notes, and reply on WhatsApp.
        </p>
      </div>
    </div>
  );
}
