"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Mark } from "@/components/mark";
import { landing } from "@/content/landing";
import { focusRing, landingPrimaryButtonClass } from "./styles";

export function WelcomeHeader() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 transition-[background-color,box-shadow,backdrop-filter] ${
        scrolled
          ? "border-b border-line bg-white/80 shadow-[0_1px_0_rgba(15,26,21,.04)] backdrop-blur-md"
          : "border-b border-transparent bg-white/70"
      }`}
    >
      <nav aria-label="Primary" className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-2 px-4 min-[761px]:px-5">
        <Link href="/welcome" className={`flex min-w-0 items-center gap-2.5 rounded-md ${focusRing}`}>
          <Mark size={32} className="ring-1 ring-line" />
          <span className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink">Mini CRM</span>
        </Link>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            data-event="cta_sign_in"
            className={`rounded-md px-1.5 py-1.5 text-sm font-semibold text-ink2 sm:px-2 ${focusRing}`}
          >
            {landing.signIn}
          </Link>
          <a
            href="#early-access"
            data-event="cta_early_access_header"
            className={`${landingPrimaryButtonClass} px-2.5 py-1.5 text-xs whitespace-nowrap min-[761px]:px-3.5 min-[761px]:text-[13px]`}
          >
            {landing.hero.primary}
          </a>
        </div>
      </nav>
    </header>
  );
}
