import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { acceptInvite } from "../team/actions";

async function createTeam(formData: FormData) {
  "use server";
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_team", { team_name: name });
  if (error) throw new Error(error.message);
  redirect("/");
}

export const instant = false;

type PendingInvite = { id: string; team_name: string };

export default async function OnboardingPage() {
  const supabase = await createClient();
  const { data: memberships } = await supabase.from("team_members").select("team_id").limit(1);
  if (memberships?.length) redirect("/");

  const { data: invites } = await supabase.rpc("my_pending_invites");
  const pending = (invites ?? []) as PendingInvite[];

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-8 p-6">
      {pending.length > 0 && (
        <section className="flex flex-col gap-3">
          <h1 className="text-2xl font-semibold">You&apos;ve been invited</h1>
          {pending.map((inv) => (
            <form
              key={inv.id}
              action={acceptInvite}
              className="flex items-center justify-between rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700"
            >
              <input type="hidden" name="id" value={inv.id} />
              <span>{inv.team_name}</span>
              <button className="rounded bg-black px-3 py-1 text-white dark:bg-white dark:text-black">
                Join
              </button>
            </form>
          ))}
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">
          {pending.length ? "Or create your own team" : "Create your team"}
        </h1>
        <form action={createTeam} className="flex flex-col gap-3">
          <input
            name="name"
            placeholder="Business name"
            required
            className="rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
          />
          <button className="rounded bg-black px-3 py-2 text-white dark:bg-white dark:text-black">
            Create team
          </button>
        </form>
      </section>
    </main>
  );
}
