import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, context: { params: Promise<{ batch: string; name: string }> }) {
  const { batch, name } = await context.params;
  if (!/^\d+-[\w-]+$/.test(batch) || name.includes("/") || name.includes("\\")) {
    return new NextResponse(null, { status: 404 });
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse(null, { status: 401 });
  const { data: membership } = await supabase.from("team_members").select("team_id").eq("user_id", user.id).limit(1).maybeSingle();
  if (!membership) return new NextResponse(null, { status: 404 });

  const path = `${membership.team_id}/${batch}/${name}`;
  const downloaded = await supabase.storage.from("imports").download(path);
  if (downloaded.error || !downloaded.data) return new NextResponse(null, { status: 404 });
  const bytes = await downloaded.data.arrayBuffer();
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": downloaded.data.type || "application/octet-stream",
      "Cache-Control": "private, max-age=60",
    },
  });
}
