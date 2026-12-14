"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SearchIcon } from "@/components/icons";
import { Avatar } from "@/components/ui";

export type Conversation = {
  id: string;
  title: string;
  phone: string;
  stage: string;
  preview: string | null;
  at: string | null;
  waiting: boolean;
};

export function InboxShell({
  items,
  children,
}: {
  items: Conversation[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const inThread = pathname.startsWith("/inbox/");
  const [query, setQuery] = useState("");
  const [onlyWaiting, setOnlyWaiting] = useState(false);
  const [shown, setShown] = useState(50);

  const waitingCount = items.filter((item) => item.waiting).length;
  const q = query.trim().toLowerCase();
  const matched = items.filter((item) => {
    if (onlyWaiting && !item.waiting) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.phone.includes(q.replace(/\D/g, "") || q) ||
      (item.preview?.toLowerCase().includes(q) ?? false)
    );
  });
  const visible = matched.slice(0, shown);

  return (
    <div className="grid min-h-0 flex-1 bg-white md:grid-cols-[320px_1fr] dark:bg-[#101513]">
      <aside
        className={`${inThread ? "hidden md:flex" : "flex"} min-h-0 flex-col border-zinc-200/80 md:border-r dark:border-zinc-800`}
      >
        <div className="flex flex-col gap-2.5 border-b border-zinc-200/80 p-3.5 dark:border-zinc-800">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Inbox</h1>
              <p className="text-[11px] tabular-nums text-zinc-500">
                {matched.length} {matched.length === 1 ? "conversation" : "conversations"}
              </p>
            </div>
            <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-xs dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => {
                  setOnlyWaiting(false);
                  setShown(50);
                }}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  !onlyWaiting
                    ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => {
                  setOnlyWaiting(true);
                  setShown(50);
                }}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  onlyWaiting
                    ? "bg-white text-emerald-700 shadow-2xs dark:bg-zinc-800 dark:text-emerald-300"
                    : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                Needs reply{waitingCount > 0 ? ` (${waitingCount})` : ""}
              </button>
            </div>
          </div>

          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setShown(50);
              }}
              placeholder="Search conversations"
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50/70 py-1.5 pr-3 pl-8 text-sm text-zinc-900 placeholder:text-zinc-400 transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-100 dark:focus:bg-zinc-900"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {visible.length ? (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {visible.map((item) => {
                const active = pathname === `/inbox/${item.id}`;
                return (
                  <li key={item.id}>
                    <Link
                      href={`/inbox/${item.id}`}
                      className={`flex items-start gap-3 px-3.5 py-3 transition ${
                        active
                          ? "bg-emerald-50/80 dark:bg-emerald-950/40"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                      }`}
                    >
                      <div className="relative mt-0.5">
                        <Avatar label={item.title} size="md" />
                        {item.waiting && (
                          <span
                            title="Waiting for a reply"
                            className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-[#101513]"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className={`truncate text-sm ${
                              item.waiting || active
                                ? "font-semibold text-zinc-900 dark:text-zinc-100"
                                : "font-medium text-zinc-800 dark:text-zinc-200"
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className="shrink-0 text-[11px] text-zinc-400 dark:text-zinc-500">
                            {formatWhen(item.at)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="truncate text-xs text-zinc-500">
                            {item.preview ?? "No messages yet"}
                          </span>
                          {item.waiting && (
                            <span className="shrink-0 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-medium text-white">
                              Reply
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="p-6 text-center text-sm text-zinc-500">
              {items.length ? "No conversations match that filter." : "No contacts yet."}
            </p>
          )}
          {shown < matched.length && (
            <button
              type="button"
              onClick={() => setShown((count) => count + 50)}
              className="w-full py-3 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Load more
            </button>
          )}
        </div>
      </aside>
      <section className={`${inThread ? "flex" : "hidden md:flex"} min-h-0 flex-col bg-[#f5f7f6] dark:bg-[#0b0f0e]`}>
        {children}
      </section>
    </div>
  );
}

function formatWhen(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}
