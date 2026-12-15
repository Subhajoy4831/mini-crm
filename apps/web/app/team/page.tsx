import { requireTeam } from "@/lib/team";
import { AppShell } from "@/components/app-shell";
import { Avatar, cardClass } from "@/components/ui";
import { removeMember, revokeInvite } from "./actions";
import { BusinessKindForm } from "./business-kind";
import { ConnectWhatsapp } from "./connect-whatsapp";
import { InviteForm } from "./invite-form";
import { SyncTemplates } from "./sync-templates";

export const instant = false;

type Member = { user_id: string; email: string; role: "owner" | "member" };
type Account = {
  display_phone: string | null;
  phone_number_id: string;
  waba_id: string | null;
  templates_synced_at: string | null;
};
type StoredTemplate = {
  id: string;
  name: string;
  language: string;
  status: string;
  body_text: string;
  needs_media: boolean;
};
type Setup = { configured: boolean; appId: string; configId: string; note?: string };

export default async function TeamPage() {
  const { supabase, user, team, role } = await requireTeam();
  const isOwner = role === "owner";

  const setupPromise: Promise<Setup> = isOwner
    ? supabase.auth.getSession().then(({ data: { session } }) =>
        session
          ? loadWhatsappSetup(session.access_token)
          : { configured: false, appId: "", configId: "", note: "Sign in again to connect a number." },
      )
    : Promise.resolve({ configured: false, appId: "", configId: "" });

  const [{ data: members }, { data: invites }, account, templateList, setup, businessKind] = await Promise.all([
    supabase.rpc("team_members_with_email", { t: team.id }),
    supabase
      .from("invites")
      .select("id, email, created_at")
      .eq("team_id", team.id)
      .is("accepted_at", null)
      .order("created_at"),
    loadAccount(supabase, team.id),
    loadTemplates(supabase, team.id),
    setupPromise,
    loadBusinessKind(supabase, team.id),
  ]);

  const memberList = (members ?? []) as Member[];

  return (
    <AppShell teamName={team.name} email={user.email ?? ""} role={role}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">Team</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Members, invites, and the WhatsApp number for{" "}
          <span className="font-medium text-zinc-700 dark:text-zinc-300">{team.name}</span>.
        </p>
      </div>

      <div className="grid max-w-3xl gap-6">
        {businessKind.ready && isOwner && (
          <section className={`${cardClass} p-5`}>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Business type</h2>
            <p className="mt-1 mb-3 text-sm text-zinc-500">
              Used when a customer file suggests contact details. It does not change the stages.
            </p>
            <BusinessKindForm initial={businessKind.value} />
          </section>
        )}
        <section className={`${cardClass} p-5`}>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">WhatsApp number</h2>
          <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">{numberLabel(account)}</p>
          <p className="mt-1 mb-3 text-xs leading-5 text-zinc-500">
            Customers message this number. The whole team sees those chats. Replies are text for 24 hours after they write, then an approved template.
          </p>
          {isOwner && (
            <ConnectWhatsapp
              appId={setup.appId}
              configId={setup.configId}
              configured={setup.configured}
              note={setup.note}
            />
          )}
        </section>
        <section className={`${cardClass} p-5`}>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Message templates</h2>
          <p className="mt-1 text-xs leading-5 text-zinc-500">
            {account?.templates_synced_at
              ? `Last synced ${new Date(account.templates_synced_at).toLocaleString()}.`
              : "Not synced yet."}{" "}
            Only approved templates can be sent. Pending and rejected ones stay on this list.
          </p>
          <a
            href={managerHref(account?.waba_id ?? null)}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
          >
            Create and edit templates in WhatsApp Manager
          </a>
          {templateList.missing ? (
            <p className="mt-3 text-sm text-zinc-500">Apply the latest database migration, then sync templates.</p>
          ) : templateList.rows.length ? (
            <ul className="mt-3 max-h-64 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800/80">
              {templateList.rows.map((template) => (
                <li key={template.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                      {template.name}{" "}
                      <span className="font-normal text-zinc-500">· {template.language}</span>
                    </p>
                    {template.body_text && (
                      <p className="truncate text-xs text-zinc-500">{template.body_text}</p>
                    )}
                    {template.needs_media && template.status === "approved" && (
                      <p className="text-xs text-zinc-500">Needs a file. This app cannot send it.</p>
                    )}
                  </div>
                  <span className="shrink-0 rounded-full border border-zinc-200 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:text-zinc-300">
                    {statusLabel(template.status)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-zinc-500">No templates yet.</p>
          )}
          {isOwner && (
            <div className="mt-3">
              <SyncTemplates />
            </div>
          )}
        </section>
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
                    <p className="text-xs text-zinc-500">Waiting for them to sign in</p>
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
            <p className="mb-3 text-xs leading-5 text-zinc-500">
              We email them a sign-in link for this address. After they sign in, they join the team from the setup screen.
            </p>
            <InviteForm />
          </section>
        )}
      </div>
    </AppShell>
  );
}

function managerHref(wabaId: string | null) {
  if (wabaId && /^\d{1,32}$/.test(wabaId)) {
    return `https://business.facebook.com/wa/manage/message-templates/?waba_id=${wabaId}`;
  }
  return "https://business.facebook.com/latest/whatsapp_manager/message_templates";
}

function statusLabel(status: string) {
  const known: Record<string, string> = {
    approved: "Approved",
    pending: "Pending",
    rejected: "Rejected",
    paused: "Paused",
    disabled: "Disabled",
    in_appeal: "In appeal",
    pending_deletion: "Pending deletion",
  };
  return known[status] ?? status.replaceAll("_", " ");
}

async function loadAccount(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
): Promise<Account | null> {
  const full = await supabase
    .from("whatsapp_accounts")
    .select("display_phone, phone_number_id, waba_id, templates_synced_at")
    .eq("team_id", teamId)
    .maybeSingle();
  if (!full.error) return full.data as Account | null;
  if (!/templates_synced_at/i.test(full.error.message)) return null;
  const plain = await supabase
    .from("whatsapp_accounts")
    .select("display_phone, phone_number_id, waba_id")
    .eq("team_id", teamId)
    .maybeSingle();
  if (!plain.data) return null;
  return { ...plain.data, templates_synced_at: null };
}

async function loadTemplates(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
): Promise<{ rows: StoredTemplate[]; missing: boolean }> {
  const result = await supabase
    .from("whatsapp_templates")
    .select("id, name, language, status, body_text, needs_media")
    .eq("team_id", teamId)
    .order("status")
    .order("name");
  if (!result.error) return { rows: (result.data ?? []) as StoredTemplate[], missing: false };
  if (/whatsapp_templates|schema cache|does not exist/i.test(result.error.message)) {
    return { rows: [], missing: true };
  }
  return { rows: [], missing: false };
}

function numberLabel(account: Account | null) {
  if (!account) return "No WhatsApp number is connected yet.";
  if (account.display_phone) return `Connected: ${account.display_phone}`;
  return `Connected. Phone number ID ${account.phone_number_id}.`;
}

async function loadWhatsappSetup(accessToken: string): Promise<Setup> {
  const apiUrl = process.env.API_URL;
  if (!apiUrl) {
    return {
      configured: false,
      appId: "",
      configId: "",
      note: "API_URL is not set, so connecting a number from here is unavailable.",
    };
  }
  try {
    const response = await fetch(`${apiUrl.replace(/\/$/, "")}/whatsapp/setup`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!response.ok) {
      return { configured: false, appId: "", configId: "", note: "The API could not load WhatsApp setup." };
    }
    const data = (await response.json()) as Setup;
    return {
      configured: Boolean(data.configured && data.appId && data.configId),
      appId: data.appId ?? "",
      configId: data.configId ?? "",
    };
  } catch {
    return {
      configured: false,
      appId: "",
      configId: "",
      note: "The API is not running, so connecting a number from here is unavailable.",
    };
  }
}

async function loadBusinessKind(
  supabase: Awaited<ReturnType<typeof requireTeam>>["supabase"],
  teamId: string,
): Promise<{ ready: boolean; value: string }> {
  const result = await supabase.from("teams").select("business_kind").eq("id", teamId).maybeSingle();
  if (result.error) return { ready: false, value: "" };
  const value = result.data && typeof result.data.business_kind === "string" ? result.data.business_kind : "";
  return { ready: true, value };
}
