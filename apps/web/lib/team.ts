import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Signed-in user plus their (first) team. Redirects when either is missing.
// Cached so a layout and its page share one sign-in check per request.
export const requireTeam = cache(async function requireTeam() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("team_members")
    .select("role, teams(id, name)")
    .eq("user_id", user.id)
    .limit(1);

  const membership = data?.[0];
  if (!membership) redirect("/onboarding");

  const team = (Array.isArray(membership.teams) ? membership.teams[0] : membership.teams) as {
    id: string;
    name: string;
  };

  return { supabase, user, team, role: membership.role as "owner" | "member" };
});
