import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BrandIcon } from "@/components/icons";
import { cardClass, inputClass, primaryButtonClass } from "@/components/ui";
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
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden p-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.12),transparent_55%)]"
      />
      <div className={`${cardClass} relative flex w-full max-w-md flex-col gap-6 p-7`}>
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
            <BrandIcon className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Welcome to Mini CRM
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Join an existing workspace or set up a new one for your business.
          </p>
        </div>

        {pending.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <h2 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
              You&apos;ve been invited
            </h2>
            {pending.map((inv) => (
              <form
                key={inv.id}
                action={acceptInvite}
                className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-4 py-3 dark:border-emerald-900/70 dark:bg-emerald-950/30"
              >
                <input type="hidden" name="id" value={inv.id} />
                <span className="font-medium text-zinc-900 dark:text-zinc-100">{inv.team_name}</span>
                <button className={primaryButtonClass}>Join team</button>
              </form>
            ))}
          </section>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
            {pending.length ? "Or create your own team" : "Create your team"}
          </h2>
          <form action={createTeam} className="flex flex-col gap-3">
            <input
              name="name"
              placeholder="Business name"
              required
              className={inputClass}
            />
            <button className={`${primaryButtonClass} w-full`}>Create team</button>
          </form>
          <p className="text-sm text-zinc-500">
            Have leads in a register, on visiting cards or in a spreadsheet?{" "}
            <Link href="/contacts" className="font-medium text-emerald-700 hover:underline dark:text-emerald-300">
              Bring them in
            </Link>{" "}
            from Contacts after the team exists.
          </p>
        </section>
      </div>
    </main>
  );
}
