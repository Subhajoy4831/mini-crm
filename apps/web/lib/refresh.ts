import { revalidatePath } from "next/cache";

// Stage, messages, notes, and reminders show up on more than one screen.
export function refreshContact(id: string) {
  revalidatePath("/");
  revalidatePath("/inbox");
  revalidatePath(`/inbox/${id}`);
  revalidatePath("/contacts");
  revalidatePath(`/contacts/${id}`);
}
