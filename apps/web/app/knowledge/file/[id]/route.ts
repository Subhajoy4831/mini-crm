import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse(null, { status: 401 });

  const { data: document } = await supabase
    .from("knowledge_documents")
    .select("storage_path, mime, name")
    .eq("id", id)
    .maybeSingle();
  if (!document) return new NextResponse(null, { status: 404 });

  const downloaded = await supabase.storage.from("knowledge").download(document.storage_path);
  if (downloaded.error || !downloaded.data) return new NextResponse(null, { status: 404 });

  const bytes = await downloaded.data.arrayBuffer();
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": document.mime || "application/octet-stream",
      "Content-Disposition": `inline; filename="${encodeURIComponent(document.name)}"`,
      "Cache-Control": "private, max-age=60",
    },
  });
}
