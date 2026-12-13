"use server";

import { landing } from "@/content/landing";
import { createClient } from "@/lib/supabase/server";

export type EarlyAccessState = { ok?: boolean; error?: string } | undefined;

export async function requestEarlyAccess(
  _prev: EarlyAccessState,
  formData: FormData,
): Promise<EarlyAccessState> {
  const name = String(formData.get("name") ?? "").trim();
  const business = String(formData.get("business") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "")
    .replace(/\D/g, "")
    .replace(/^00/, "");

  if (name.length < 1 || name.length > 80) return { error: landing.form.errors.name };
  if (business.length < 1 || business.length > 80) return { error: landing.form.errors.business };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
    return { error: landing.form.errors.email };
  }
  if (!/^[0-9]{8,15}$/.test(phone)) return { error: landing.form.errors.phone };

  const supabase = await createClient();
  const { error } = await supabase.from("early_access_requests").insert({
    name,
    business,
    email,
    phone,
  });

  if (error) return { error: landing.form.errors.save };
  return { ok: true };
}
