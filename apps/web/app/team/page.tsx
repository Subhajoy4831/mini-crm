import Link from "next/link";
import { requireTeam } from "@/lib/team";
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

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-8 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{team.name}: team</h1>
        <Link href="/" className="text-sm underline">
          Back
        </Link>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Members</h2>
        <ul className="divide-y divide-zinc-200 rounded border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {((members ?? []) as Member[]).map((m) => (
            <li key={m.user_id} className="flex items-center justify-between px-3 py-2">
              <span>
                {m.email}
                {m.user_id === user.id && " (you)"}
              </span>
              <span className="flex items-center gap-3 text-sm text-zinc-500">
                {m.role}
                {isOwner && m.user_id !== user.id && (
                  <form action={removeMember}>
                    <input type="hidden" name="user_id" value={m.user_id} />
                    <button className="text-red-600 hover:underline">Remove</button>
                  </form>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Pending invites</h2>
        {invites?.length ? (
          <ul className="divide-y divide-zinc-200 rounded border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {invites.map((i) => (
              <li key={i.id} className="flex items-center justify-between px-3 py-2">
                <span>{i.email}</span>
                {isOwner && (
                  <form action={revokeInvite}>
                    <input type="hidden" name="id" value={i.id} />
                    <button className="text-sm text-red-600 hover:underline">Revoke</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-500">No pending invites.</p>
        )}
      </section>

      {isOwner && (
        <section className="flex flex-col gap-3">
          <h2 className="font-medium">Invite a teammate</h2>
          <InviteForm />
        </section>
      )}
    </main>
  );
}
