import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy — Mini CRM",
  description: "How Mini CRM handles uploaded documents.",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-5 py-16 text-zinc-800">
      <h1 className="text-3xl font-semibold tracking-tight text-zinc-950">Privacy</h1>
      <p className="text-base leading-7">
        Documents a team uploads, and files a customer sends that someone asks the app to read, are sent to OpenAI to be read.
        Knowledge files are kept until the team deletes them. An import that has not been finished is kept until it is discarded, or for 7 days.
        A reading of a customer file is not kept unless someone accepts it as a note.
      </p>
      <p className="text-base leading-7">
        Identity numbers are not stored. A person only sees documents for a team they belong to.
      </p>
      <Link href="/welcome" className="text-sm font-semibold text-emerald-700">
        Back
      </Link>
    </main>
  );
}