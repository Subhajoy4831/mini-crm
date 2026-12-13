"use client";

import { useActionState } from "react";
import { BrandIcon } from "@/components/icons";
import { cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { login, signup, type AuthState } from "./actions";

export default function LoginPage() {
  const [loginState, loginAction, loginPending] = useActionState<AuthState, FormData>(login, undefined);
  const [signupState, signupAction, signupPending] = useActionState<AuthState, FormData>(signup, undefined);

  const state = signupState ?? loginState;
  const pending = loginPending || signupPending;

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden p-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.12),transparent_55%)]"
      />
      <div className={`${cardClass} relative w-full max-w-sm p-7`}>
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
            <BrandIcon className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Mini CRM
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Shared WhatsApp inbox & leads for small teams
          </p>
        </div>

        <form className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Email</span>
            <input
              name="email"
              type="email"
              placeholder="you@business.com"
              required
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Password</span>
            <input
              name="password"
              type="password"
              placeholder="At least 6 characters"
              minLength={6}
              required
              className={inputClass}
            />
          </label>

          {state?.error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              {state.error}
            </p>
          )}
          {state?.message && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
              {state.message}
            </p>
          )}

          <div className="mt-1 flex gap-2.5">
            <button formAction={loginAction} disabled={pending} className={`${primaryButtonClass} flex-1`}>
              {loginPending ? "Logging in…" : "Log in"}
            </button>
            <button formAction={signupAction} disabled={pending} className={`${secondaryButtonClass} flex-1`}>
              {signupPending ? "Signing up…" : "Sign up"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
