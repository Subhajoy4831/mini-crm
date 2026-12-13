export const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-g600";

export const headingClass =
  "max-w-3xl text-[28px] leading-[1.15] font-semibold tracking-[-0.02em] min-[761px]:text-[38px]";

export const landingPrimaryButtonClass = `inline-flex min-h-11 items-center justify-center rounded-xl bg-g600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(15,122,80,.22)] transition hover:bg-g800 disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`;

export const landingSecondaryButtonClass = `inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-g50 ${focusRing}`;

export const landingInputClass =
  "min-h-11 w-full rounded-xl border-[1.5px] border-line bg-white px-3 py-2.5 text-base text-ink shadow-none outline-none transition placeholder:text-ink3 focus:border-g500 focus:shadow-[0_0_0_4px_rgba(18,160,95,.14)]";
