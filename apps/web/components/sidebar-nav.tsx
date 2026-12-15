"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BoltIcon, BookIcon, ContactsIcon, HomeIcon, InboxIcon, TeamIcon } from "./icons";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: HomeIcon, exact: true },
  { href: "/inbox", label: "Inbox", icon: InboxIcon, exact: false },
  { href: "/contacts", label: "Contacts", icon: ContactsIcon, exact: false },
  { href: "/knowledge", label: "Knowledge", icon: BookIcon, exact: false },
  { href: "/templates", label: "Quick replies", icon: BoltIcon, exact: false },
  { href: "/team", label: "Team", icon: TeamIcon, exact: false },
] as const;

export function SidebarNav({ variant = "desktop" }: { variant?: "desktop" | "mobile" }) {
  const pathname = usePathname();

  const isActive = (href: string, exact: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  if (variant === "mobile") {
    return (
      <nav aria-label="Primary" className="flex gap-1 overflow-x-auto px-3 pb-2.5">
        {NAV_ITEMS.map(({ href, label, icon: Icon, exact }) => {
          const active = isActive(href, exact);
          return (
            <Link
              key={href}
              href={href}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-100"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Primary" className="flex flex-1 flex-col gap-1 px-3 py-4">
      {NAV_ITEMS.map(({ href, label, icon: Icon, exact }) => {
        const active = isActive(href, exact);
        return (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
              active
                ? "bg-emerald-50 text-emerald-800 shadow-2xs ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/80"
                : "text-zinc-600 hover:bg-zinc-100/80 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100"
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 ${
                active ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-400 dark:text-zinc-500"
              }`}
            />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
