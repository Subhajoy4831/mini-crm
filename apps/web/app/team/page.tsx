import { requireTeam } from "@/lib/team";
import { AppShell } from "@/components/app-shell";
import { Avatar, cardClass } from "@/components/ui";
import { removeMember, revokeInvite } from "./actions";
import { InviteForm } from "./invite-form";

export const instant = false;

type Member = { user_id: string; email: string; role: "owner" | "member" };

export default async function TeamPage() {
  const { supabase, user, team, role } = await requireTeam();
  const isOwner = role === "owner";

  const [{ data: members }, { data: invites }] = await Promise.all([
    supabase.rpc("team_members_with_email", { t: team.id }),
    supabase
      .from("invites")
      .select("id, email, created_at")
      .eq("team_id", team.id)
      .is("accepted_at", null)
      .order("created_at"),
  ]);

  const memberList = (members ?? []) as Member[];

  return (
    <AppShell teamName={team.name} email={user.email ?? ""} role={role}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">Team</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Manage members and pending invites for <span className="font-medium text-zinc-700 dark:text-zinc-300">{team.name}</span>.
        </p>
      </div>

      <div className="grid max-w-3xl gap-6">
        <section className={`${cardClass} overflow-hidden`}>
          <header className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5 dark:border-zinc-800/80">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Members</h2>
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
              {memberList.length}
            </span>
          </header>
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {memberList.map((m) => (
              <li key={m.user_id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar label={m.email} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {m.email}
                      {m.user_id === user.id && (
                        <span className="ml-1.5 text-xs font-normal text-zinc-400">(you)</span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                      m.role === "owner"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                    }`}
                  >
                    {m.role}
                  </span>
                  {isOwner && m.user_id !== user.id && (
                    <form action={removeMember}>
                      <input type="hidden" name="user_id" value={m.user_id} />
                      <button className="text-xs font-medium text-red-600 hover:underline dark:text-red-400">
                        Remove
                      </button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${cardClass} overflow-hidden`}>
          <header className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5 dark:border-zinc-800/80">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Pending invites</h2>
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
              {invites?.length ?? 0}
            </span>
          </header>
          {invites?.length ? (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {invites.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">{i.email}</p>
                    <p className="text-xs text-zinc-500">Waiting to sign up or log in</p>
                  </div>
                  {isOwner && (
                    <form action={revokeInvite}>
                      <input type="hidden" name="id" value={i.id} />
                      <button className="text-xs font-medium text-red-600 hover:underline dark:text-red-400">
                        Revoke
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-4 text-sm text-zinc-500">No pending invites.</p>
          )}
        </section>

        {isOwner && (
          <section className={`${cardClass} p-5`}>
            <h2 className="mb-1 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Invite a teammate
            </h2>
            <p className="mb-3 text-xs text-zinc-500">
              Invite emails aren&apos;t sent automatically yet — let your teammate know which email to sign up with.
            </p>
            <InviteForm />
          </section>
        )}
      </div>
    </AppShell>
  );
}
