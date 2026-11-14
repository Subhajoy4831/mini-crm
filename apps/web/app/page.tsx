import Link from "next/link";
import { requireTeam } from "@/lib/team";
import { logout } from "./login/actions";

// Reads the session, so it can't be prerendered; revisit with Suspense later.
export const instant = false;

export default async function Home() {
  const { user, team, role } = await requireTeam();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-4 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{team.name}</h1>
        <nav className="flex items-center gap-3">
          <Link href="/contacts" className="text-sm underline">
            Contacts
          </Link>
          <Link href="/team" className="text-sm underline">
            Team
          </Link>
          <form action={logout}>
            <button className="rounded border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700">
              Log out
            </button>
          </form>
        </nav>
      </header>
      <p className="text-zinc-600 dark:text-zinc-400">
        Signed in as {user.email} ({role}). The shared inbox comes next.
      </p>
    </main>
  );
}
