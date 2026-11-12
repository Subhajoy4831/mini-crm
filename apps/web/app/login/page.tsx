"use client";

import { useActionState } from "react";
import { login, signup, type AuthState } from "./actions";

export default function LoginPage() {
  const [loginState, loginAction, loginPending] = useActionState<AuthState, FormData>(login, undefined);
  const [signupState, signupAction, signupPending] = useActionState<AuthState, FormData>(signup, undefined);

  const state = signupState ?? loginState;
  const pending = loginPending || signupPending;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">Mini CRM</h1>
      <form className="flex flex-col gap-3">
        <input
          name="email"
          type="email"
          placeholder="Email"
          required
          className="rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <input
          name="password"
          type="password"
          placeholder="Password (min 6 characters)"
          minLength={6}
          required
          className="rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
        />
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.message && <p className="text-sm text-green-600">{state.message}</p>}
        <div className="flex gap-2">
          <button
            formAction={loginAction}
            disabled={pending}
            className="flex-1 rounded bg-black px-3 py-2 text-white disabled:opacity-50 dark:bg-white dark:text-black"
          >
            Log in
          </button>
          <button
            formAction={signupAction}
            disabled={pending}
            className="flex-1 rounded border border-zinc-300 px-3 py-2 disabled:opacity-50 dark:border-zinc-700"
          >
            Sign up
          </button>
        </div>
      </form>
    </main>
  );
}
