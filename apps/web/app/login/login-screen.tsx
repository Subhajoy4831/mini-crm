"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Mark } from "@/components/mark";
import { landing } from "@/content/landing";
import { login, signup, type AuthState } from "./actions";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-g500";

export function LoginScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const mode = params.get("mode") === "signup" ? "signup" : "login";
  const [showPassword, setShowPassword] = useState(false);

  const [loginState, loginAction, loginPending] = useActionState<AuthState, FormData>(login, undefined);
  const [signupState, signupAction, signupPending] = useActionState<AuthState, FormData>(signup, undefined);

  const state = mode === "signup" ? signupState : loginState;
  const pending = mode === "signup" ? signupPending : loginPending;
  const action = mode === "signup" ? signupAction : loginAction;

  function selectMode(next: "login" | "signup") {
    setShowPassword(false);
    router.replace(next === "signup" ? "/login?mode=signup" : "/login", { scroll: false });
  }

  return (
    <div className="grid min-h-dvh grid-cols-1 min-[761px]:grid-cols-[1.1fr_1fr]">
      <BrandPanel />

      <section className="flex items-start justify-center px-6 pt-7 pb-10 min-[761px]:items-center min-[761px]:p-12">
        <div className="w-full max-w-[400px]">
          <div role="tablist" aria-label="Account" className="mb-[26px] grid grid-cols-2 rounded-xl bg-[#e9eeeb] p-1 min-[761px]:mb-[34px]">
            <Tab selected={mode === "login"} onSelect={() => selectMode("login")} id="tab-login">
              Log in
            </Tab>
            <Tab selected={mode === "signup"} onSelect={() => selectMode("signup")} id="tab-signup">
              Sign up
            </Tab>
          </div>

          <div role="tabpanel" id="login-panel" aria-labelledby={mode === "login" ? "tab-login" : "tab-signup"}>
            <h1 className="text-[25px] font-bold tracking-[-0.02em] text-ink min-[761px]:text-[30px]">
              {mode === "signup" ? "Create your account" : "Welcome back"}
            </h1>
            <p className="mt-2 text-[15px] text-ink2">
              {mode === "signup" ? "Start a team, or join one you've been invited to." : "Log in to your team's inbox."}
            </p>

            <form className="mt-0">
              <label htmlFor="email" className="mt-[26px] mb-2 block text-[13.5px] font-semibold text-[#2c3833]">
                Work email
              </label>
              <div className="relative">
                <MailIcon />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  className="login-input h-[50px] w-full rounded-xl border-[1.5px] border-line bg-white pr-[46px] pl-11 text-[15px] text-ink outline-none focus:border-g500 focus:shadow-[0_0_0_4px_rgba(18,160,95,.14)]"
                />
              </div>

              <label htmlFor="password" className="mt-[26px] mb-2 block text-[13.5px] font-semibold text-[#2c3833]">
                Password
              </label>
              <div className="relative">
                <LockIcon />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  minLength={6}
                  required
                  className="login-input h-[50px] w-full rounded-xl border-[1.5px] border-line bg-white pr-[46px] pl-11 text-[15px] text-ink outline-none focus:border-g500 focus:shadow-[0_0_0_4px_rgba(18,160,95,.14)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className={`absolute top-1/2 right-3 -translate-y-1/2 bg-transparent text-[12.5px] font-semibold text-g600 ${focusRing}`}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              {mode === "signup" && <p className="mt-2 text-[12.5px] text-ink3">At least 6 characters.</p>}

              {state?.error && (
                <p role="alert" className="mt-[18px] rounded-[10px] bg-[#fdecec] px-3 py-2.5 text-[13.5px] font-medium text-[#c23b3b]">
                  {state.error}
                </p>
              )}
              {state?.message && (
                <p role="status" className="mt-[18px] rounded-[10px] bg-g50 px-3 py-2.5 text-[13.5px] font-medium text-g600">
                  {state.message}
                </p>
              )}

              <button
                formAction={action}
                disabled={pending}
                className={`mt-[30px] flex h-[52px] w-full items-center justify-center gap-2 rounded-xl border-0 bg-[linear-gradient(180deg,#14ac66,#0e8c52)] text-[15.5px] font-semibold text-white shadow-[0_8px_20px_rgba(15,140,82,.28),inset_0_1px_0_rgba(255,255,255,.2)] disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
              >
                {pending
                  ? mode === "signup"
                    ? "Creating account…"
                    : "Logging in…"
                  : mode === "signup"
                    ? "Create account"
                    : "Log in"}
                {!pending && <ArrowIcon />}
              </button>
            </form>

            <div className="mt-7 mb-[18px] flex items-center gap-3 text-[12.5px] text-ink3">
              <span className="h-px flex-1 bg-line" />
              {mode === "signup" ? "Already have an account?" : "New to Mini CRM?"}
              <span className="h-px flex-1 bg-line" />
            </div>

            {mode === "signup" ? (
              <Link
                href="/login"
                className={`flex items-start gap-3 rounded-xl border border-line bg-white px-4 py-3.5 text-[13.5px] leading-[1.45] text-ink2 ${focusRing}`}
              >
                <PersonPlusIcon />
                <span>
                  <span className="font-semibold text-ink">Log in</span> to your team&apos;s inbox.
                </span>
              </Link>
            ) : (
              <div className="flex items-start gap-3 rounded-xl border border-line bg-white px-4 py-3.5 text-[13.5px] leading-[1.45] text-ink2">
                <PersonPlusIcon />
                <span>
                  <span className="font-semibold text-ink">Sign up to start a team</span>, or use the email your teammate
                  invited to join theirs.
                </span>
              </div>
            )}

            <div className="mt-[30px] flex items-center justify-between text-[13px] text-ink3">
              <span>© 2026 Mini CRM</span>
              <Link href="/welcome" data-event="cta_see_product" className={`font-semibold text-g600 no-underline ${focusRing}`}>
                {landing.loginLink} →
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function Tab({
  selected,
  onSelect,
  id,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={id}
      aria-selected={selected}
      aria-controls="login-panel"
      onClick={onSelect}
      className={`rounded-[9px] px-2.5 py-2.5 text-[14px] font-semibold ${focusRing} ${
        selected ? "bg-white text-ink shadow-[0_1px_3px_rgba(0,0,0,.1)]" : "bg-transparent text-ink2"
      }`}
    >
      {children}
    </button>
  );
}

function BrandPanel() {
  return (
    <section className="relative flex flex-col overflow-hidden bg-[radial-gradient(120%_90%_at_0%_0%,#13734c_0%,var(--g800)_45%,var(--g900)_100%)] px-6 pt-7 pb-[30px] text-[#eaf7f0] min-[761px]:px-16 min-[761px]:py-14">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.18] [background-image:radial-gradient(rgba(255,255,255,0.55)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(160deg,#000_10%,transparent_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 -bottom-[200px] h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(46,204,128,0.35),transparent_65%)]"
      />

      <div className="relative flex items-center gap-3 text-[19px] font-bold tracking-[-0.01em]">
        <Mark />
        Mini CRM
      </div>

      <p className="relative mt-7 max-w-[520px] text-[30px] leading-[1.08] font-bold tracking-[-0.025em] min-[761px]:mt-[72px] min-[761px]:text-[46px]">
        Never let a WhatsApp lead <span className="text-[#7ff0b4]">go cold.</span>
      </p>
      <p className="relative mt-2.5 max-w-[470px] text-[15px] leading-[1.55] text-[#bfe0cf] min-[761px]:mt-[18px] min-[761px]:text-[17px]">
        One shared inbox for your team, with today&apos;s follow-ups, unanswered chats and new leads in a single list.
      </p>

      <div aria-hidden="true" className="relative mt-10 hidden h-[420px] w-[420px] min-[761px]:block">
        <div className="rounded-2xl bg-white px-[18px] pt-[18px] pb-2 text-ink shadow-[0_24px_60px_rgba(0,0,0,.35),0_2px_6px_rgba(0,0,0,.15)]">
          <div className="mb-2.5 flex items-center justify-between">
            <b className="text-[14px]">Today</b>
            <small className="text-[12px] text-ink3">Mon, 14 Dec</small>
          </div>
          <div>
            <TodayRow tone="red" label="Follow-ups due or overdue" count="3" icon={<ClockIcon />} />
            <TodayRow tone="amber" label="Waiting on a reply" count="2" icon={<ChatIcon />} />
            <TodayRow tone="blue" label="New leads with no owner" count="1" icon={<PersonIcon />} />
            <TodayRow tone="green" label="In Talks, quiet for 3 days" count="4" icon={<PulseIcon />} />
          </div>
        </div>

        <div className="absolute top-[238px] left-[260px] w-[290px] rotate-[1.5deg] rounded-2xl bg-white p-3.5 text-ink shadow-[0_24px_60px_rgba(0,0,0,.35),0_2px_6px_rgba(0,0,0,.15)]">
          <div className="mb-2 max-w-[88%] rounded-[4px_12px_12px_12px] bg-[#f1f4f2] px-[11px] py-2 text-[12.5px] leading-[1.4]">
            Can you share the price for the 3-month plan?
          </div>
          <div className="mb-2 ml-auto max-w-[88%] rounded-[10px] border border-dashed border-[#e8cf73] bg-[#fff7db] px-[11px] py-2 text-[12.5px] leading-[1.4] text-[#5d4a00]">
            <em className="mb-0.5 block text-[10.5px] font-semibold tracking-[0.04em] text-[#9a7b00] not-italic uppercase">
              Note · Riya
            </em>
            Offered 10% off on call, honour it.
          </div>
          <div className="mt-1 flex gap-1.5">
            <span className="inline-flex items-center gap-[5px] rounded-full border border-[#cfe9db] bg-g50 px-2.5 py-1.5 text-[11.5px] font-semibold text-g600">
              <SparkIcon />
              Draft reply
            </span>
            <span className="inline-flex items-center rounded-full border border-[#cfe9db] bg-g50 px-2.5 py-1.5 text-[11.5px] font-semibold text-g600">
              Summarize
            </span>
          </div>
        </div>
      </div>

      <div className="relative mt-auto hidden items-center gap-7 pt-10 text-[13.5px] text-[#cfe8db] min-[761px]:flex">
        <Point>Shared team inbox</Point>
        <Point>Notes inside the chat</Point>
        <Point>AI drafts, you send</Point>
      </div>
    </section>
  );
}

const TONES = {
  red: { tile: "bg-[#fdecec] text-[#c23b3b]", pill: "bg-[#fdecec] text-[#c23b3b]" },
  amber: { tile: "bg-[#fff4e0] text-[#b26a00]", pill: "bg-[#fff4e0] text-[#b26a00]" },
  blue: { tile: "bg-[#e8f0ff] text-[#2f5fd0]", pill: "bg-[#e8f0ff] text-[#2f5fd0]" },
  green: { tile: "bg-g100 text-g600", pill: "bg-g100 text-g600" },
} as const;

function TodayRow({
  tone,
  label,
  count,
  icon,
}: {
  tone: keyof typeof TONES;
  label: string;
  count: string;
  icon: React.ReactNode;
}) {
  const colors = TONES[tone];
  return (
    <div className="flex items-center gap-3 border-t border-[#eef2ef] px-1 py-2 text-[13.5px] first:border-t-0">
      <span className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px] ${colors.tile}`}>{icon}</span>
      <span className="flex-1 text-[#24302b]">{label}</span>
      <span className={`min-w-[26px] rounded-full px-2 py-[3px] text-center text-[13px] font-bold ${colors.pill}`}>
        {count}
      </span>
    </div>
  );
}

function Point({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <CheckIcon />
      {children}
    </div>
  );
}

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M5 12l5 5 9-10" stroke="#7ff0b4" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
    </svg>
  );
}

function PersonIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </svg>
  );
}

function PulseIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M3 12h4l3-7 4 14 3-7h4" />
    </svg>
  );
}

function SparkIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7b8882" strokeWidth="2" aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2">
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3.5 6.5l8.5 6.5 8.5-6.5" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7b8882" strokeWidth="2" aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2">
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function PersonPlusIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0f7a50" strokeWidth="2" aria-hidden="true" className="mt-px shrink-0">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M19 8v6M22 11h-6" />
    </svg>
  );
}
