import type { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

export async function sweepOldImports(supabase: Db, teamId: string): Promise<void> {
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const listed = await supabase.storage.from("imports").list(teamId, { limit: 100 });
  if (listed.error || !listed.data) return;
  for (const folder of listed.data) {
    const stamp = Number(folder.name.split("-")[0]);
    if (!Number.isFinite(stamp) || stamp > cutoff) continue;
    const files = await supabase.storage.from("imports").list(`${teamId}/${folder.name}`, { limit: 30 });
    const paths = (files.data ?? []).filter((file) => file.name).map((file) => `${teamId}/${folder.name}/${file.name}`);
    if (paths.length) await supabase.storage.from("imports").remove(paths);
  }
}
