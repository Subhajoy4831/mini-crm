"use client";

import { useActionState, useState } from "react";
import { landing } from "@/content/landing";
import { requestEarlyAccess, type EarlyAccessState } from "./actions";
import { landingInputClass, landingPrimaryButtonClass } from "./styles";

export function EarlyAccessForm() {
  const [state, action, pending] = useActionState<EarlyAccessState, FormData>(
    requestEarlyAccess,
    undefined,
  );

  if (state?.ok) {
    return (
      <p role="status" className="rounded-xl bg-g50 px-4 py-3 text-sm font-medium text-g800">
        {landing.form.success}
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3.5">
      <Field label={landing.form.name} name="name" autoComplete="name" required />
      <Field label={landing.form.business} name="business" autoComplete="organization" required />
      <Field label={landing.form.email} name="email" type="email" autoComplete="email" required />
      <PhoneField />

      {state?.error && (
        <p role="alert" className="rounded-[10px] bg-[#fdecec] px-3 py-2.5 text-sm font-medium text-[#c23b3b]">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        data-event="cta_early_access_final"
        disabled={pending}
        className={`${landingPrimaryButtonClass} w-full`}
      >
        {pending ? landing.form.pending : landing.form.submit}
      </button>
      {/* TODO: Add "We'll reply to set up a call. No payment." once a call is the
          actual reply. Payment is not taken, but the product only promises a
          setup conversation about linking the number. */}
    </form>
  );
}

function PhoneField() {
  const [national, setNational] = useState("");
  const hintId = "phone-hint";
  const submitted = national ? `91${national}` : "";

  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-ink">{landing.form.phone}</span>
      <span className="flex min-h-11 items-center overflow-hidden rounded-xl border-[1.5px] border-line bg-white focus-within:border-g500 focus-within:shadow-[0_0_0_4px_rgba(18,160,95,.14)]">
        <span className="shrink-0 pl-3 text-base text-ink select-none sm:text-sm">
          <span className="sr-only">Country code </span>
          +91{" "}
        </span>
        <input
          value={national}
          onChange={(event) => setNational(nationalDigits(event.target.value))}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          required
          aria-describedby={hintId}
          className="min-h-11 min-w-0 flex-1 border-0 bg-transparent px-2 py-2.5 text-base text-ink outline-none sm:text-sm"
        />
      </span>
      <input type="hidden" name="phone" value={submitted} />
      <span id={hintId} className="text-sm text-ink3">
        {landing.form.phoneHint}
      </span>
    </label>
  );
}

function nationalDigits(raw: string) {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("91") && digits.length > 10) digits = digits.slice(2);
  return digits.slice(0, 13);
}

function Field({
  label,
  name,
  type = "text",
  autoComplete,
  required,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete: string;
  required?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-ink">{label}</span>
      <input name={name} type={type} autoComplete={autoComplete} required={required} className={landingInputClass} />
    </label>
  );
}
