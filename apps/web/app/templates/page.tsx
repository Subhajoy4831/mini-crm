import { requireTeam } from "@/lib/team";
import { AppShell } from "@/components/app-shell";
import { BoltIcon } from "@/components/icons";
import { cardClass } from "@/components/ui";
import { deleteTemplate } from "./actions";
import { TemplateForm } from "./form";

export const instant = false;

export default async function TemplatesPage() {
  const { supabase, user, team, role } = await requireTeam();
  const { data: templates } = await supabase
    .from("templates")
    .select("id, title, body")
    .eq("team_id", team.id)
    .order("title");

  return (
    <AppShell teamName={team.name} email={user.email ?? ""} role={role}>
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Quick replies
          </h1>
          <span className="rounded-full bg-zinc-200/70 px-2.5 py-0.5 text-xs font-medium tabular-nums text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {templates?.length ?? 0}
          </span>
        </div>
        <p className="mt-1 text-sm text-zinc-500">
          Reusable replies anyone on the team can drop into an Inbox message. Only the team owner can add or delete them.
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div>
          {templates?.length ? (
            <ul className="grid gap-3.5 sm:grid-cols-2">
              {templates.map((template) => (
                <li key={template.id} className={`${cardClass} flex flex-col justify-between p-4`}>
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                          <BoltIcon className="h-3.5 w-3.5" />
                        </span>
                        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {template.title}
                        </h2>
                      </div>
                      {role === "owner" && (
                        <form action={deleteTemplate}>
                          <input type="hidden" name="id" value={template.id} />
                          <button className="text-xs font-medium text-red-600 hover:underline dark:text-red-400">
                            Delete
                          </button>
                        </form>
                      )}
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {template.body}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className={`${cardClass} flex flex-col items-center justify-center gap-2 py-12 text-center`}>
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
                <BoltIcon className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">No quick replies yet</p>
              <p className="max-w-xs text-xs text-zinc-500">
                Save common answers like pricing, store hours, or “I&apos;ll check and get back to you”.
              </p>
            </div>
          )}
        </div>

        {role === "owner" && (
          <section className={`${cardClass} p-5`}>
            <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Add a quick reply
            </h2>
            <TemplateForm />
          </section>
        )}
      </div>
    </AppShell>
  );
}
