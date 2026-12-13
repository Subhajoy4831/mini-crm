import Link from "next/link";
import { logout } from "@/app/login/actions";
import { BrandIcon, LogOutIcon } from "./icons";
import { SidebarNav } from "./sidebar-nav";
import { Avatar } from "./ui";

export function AppShell({
  teamName,
  email,
  role,
  fullBleed = false,
  children,
}: {
  teamName: string;
  email: string;
  role: string;
  fullBleed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex min-h-dvh flex-col md:flex-row ${fullBleed ? "h-dvh overflow-hidden" : ""}`}>
      {/* Desktop sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col md:border-r md:border-zinc-200/80 md:bg-white dark:md:border-zinc-800 dark:md:bg-[#101513]">
        <div className="flex items-center gap-2.5 border-b border-zinc-200/80 px-4 py-4 dark:border-zinc-800">
          <Link
            href="/"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs"
          >
            <BrandIcon className="h-4.5 w-4.5" />
          </Link>
          <div className="min-w-0">
            <Link href="/" className="block truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {teamName}
            </Link>
            <p className="text-[11px] font-medium text-zinc-500">Mini CRM</p>
          </div>
        </div>

        <SidebarNav variant="desktop" />

        <div className="border-t border-zinc-200/80 p-3 dark:border-zinc-800">
          <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
            <Avatar label={email || "User"} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">{email}</p>
              <p className="text-[11px] capitalize text-zinc-500">{role}</p>
            </div>
          </div>
          <form action={logout} className="mt-1.5">
            <button className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100">
              <LogOutIcon className="h-3.5 w-3.5" />
              Log out
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-20 border-b border-zinc-200/80 bg-white/95 backdrop-blur-sm md:hidden dark:border-zinc-800 dark:bg-[#101513]/95">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <BrandIcon className="h-4 w-4" />
            </span>
            <span className="truncate text-sm font-semibold">{teamName}</span>
          </Link>
          <form action={logout}>
            <button className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:text-zinc-300">
              <LogOutIcon className="h-3.5 w-3.5" />
              Log out
            </button>
          </form>
        </div>
        <SidebarNav variant="mobile" />
      </header>

      {/* Main content */}
      {fullBleed ? (
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</main>
      ) : (
        <main className="min-w-0 flex-1">
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
            {children}
          </div>
        </main>
      )}
    </div>
  );
}
