import type { Metadata } from "next";
import Link from "next/link";
import { landing } from "@/content/landing";
import { EarlyAccessForm } from "./early-access-form";
import { WelcomeHeader } from "./header";
import { AiCallout, AiMock, CompactFeatures, ContactsMock, InboxMock, NoteMock, ProblemSnippet } from "./mocks";
import { focusRing, headingClass, landingPrimaryButtonClass, landingSecondaryButtonClass } from "./styles";
import { WorkListPreview } from "./work-list-preview";

export const metadata: Metadata = {
  title: landing.meta.title,
  description: landing.meta.description,
  openGraph: {
    title: landing.meta.ogTitle,
    description: landing.meta.ogDescription,
    type: "website",
    siteName: "Mini CRM",
  },
  twitter: {
    card: "summary",
    title: landing.meta.ogTitle,
    description: landing.meta.ogDescription,
  },
};

const showcases = [
  { title: "One inbox for the business number.", mock: <InboxMock /> },
  { title: "A note in the thread, not in a side chat.", mock: <NoteMock />, large: true },
  { title: "A name next to every lead.", mock: <ContactsMock /> },
];

export default function WelcomePage() {
  return (
    <div className="welcome-root flex min-h-dvh flex-1 flex-col overflow-x-clip bg-page text-ink">
      <a
        href="#main"
        className={`sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-ink ${focusRing}`}
      >
        {landing.skip}
      </a>

      <WelcomeHeader />

      <main id="main" className="flex-1">
        <section aria-labelledby="hero-heading" className="bg-white">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 pt-10 pb-[72px] min-[761px]:pt-16 min-[761px]:pb-[112px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-14">
            <div className="max-w-xl min-w-0">
              <h1
                id="hero-heading"
                className="text-[32px] leading-[1.12] font-semibold tracking-[-0.02em] text-ink min-[761px]:text-5xl min-[761px]:leading-[1.08]"
              >
                {landing.hero.headline}
              </h1>
              <p className="mt-4 text-base leading-7 text-ink2 min-[761px]:text-lg">{landing.hero.subhead}</p>
              <div className="mt-6 flex flex-col gap-2.5 min-[761px]:flex-row min-[761px]:flex-wrap">
                <a href="#early-access" data-event="cta_early_access_hero" className={`${landingPrimaryButtonClass} w-full min-[761px]:w-auto`}>
                  {landing.hero.primary}
                </a>
                <a href="#how-it-works" data-event="cta_see_how_it_works" className={`${landingSecondaryButtonClass} w-full min-[761px]:w-auto`}>
                  {landing.hero.secondary}
                </a>
              </div>
            </div>
            <WorkListPreview />
          </div>
        </section>

        <Band id="problem" heading={landing.problem.heading} tone="page">
          <ol className="grid gap-4 min-[761px]:grid-cols-3">
            {landing.problem.moments.map((moment, index) => (
              <li key={moment.title} className="min-w-0 rounded-2xl bg-white p-7">
                <ProblemSnippet index={index} />
                <h3 className="text-base font-semibold leading-snug text-ink">{moment.title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink2">{moment.body}</p>
              </li>
            ))}
          </ol>
        </Band>

        <Band id="how-it-works" heading={landing.how.heading} tone="white">
          <ol className="grid max-w-3xl gap-8">
            {landing.how.steps.map((step, index) => (
              <li key={step.title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-g600 text-sm font-semibold text-white">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-ink">{step.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-ink2">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </Band>

        <Band id="features" heading={landing.features.heading} tone="page">
          <div className="grid gap-14 min-[761px]:gap-20">
            {showcases.map((showcase, index) => {
              const item = landing.features.items.find((entry) => entry.title === showcase.title);
              if (!item) return null;
              const flip = index % 2 === 1;
              return (
                <div
                  key={item.title}
                  className={`grid min-w-0 items-center gap-6 min-[761px]:grid-cols-2 min-[761px]:gap-12 ${showcase.large ? "min-[761px]:gap-16" : ""}`}
                >
                  <div className={`min-w-0 ${flip ? "min-[761px]:order-2" : ""}`}>
                    <h3 className="text-[22px] leading-snug font-semibold tracking-[-0.02em] text-ink min-[761px]:text-[28px]">
                      {item.title}
                    </h3>
                    <p className="mt-3 text-[15px] leading-7 text-ink2">{item.body}</p>
                  </div>
                  <div className={`min-w-0 ${flip ? "min-[761px]:order-1" : ""}`}>{showcase.mock}</div>
                </div>
              );
            })}
          </div>
          <div className="mt-16 min-[761px]:mt-20">
            <CompactFeatures />
          </div>
        </Band>

        <section aria-labelledby="ai-heading" className="welcome-reveal scroll-mt-20 bg-g900 text-white">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-[72px] min-[761px]:py-[112px] min-[761px]:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
            <div className="min-w-0">
              <h2 id="ai-heading" className={`${headingClass} text-white`}>
                {landing.ai.heading}
              </h2>
              <p className="mt-4 max-w-xl text-base leading-7 text-[#d5ebe1]">{landing.ai.intro}</p>
              <ul className="mt-8 grid gap-6">
                {landing.ai.items.map((item) => (
                  <li key={item.title}>
                    <h3 className="text-base font-semibold text-white">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-6 text-[#d5ebe1]">{item.body}</p>
                  </li>
                ))}
              </ul>
              <AiCallout />
            </div>
            <AiMock />
          </div>
        </section>

        <Band id="comparison" heading={landing.comparison.heading} tone="white">
          <Comparison />
        </Band>

        <div id="small-teams" className="welcome-reveal bg-page">
          <div className="mx-auto w-full max-w-6xl px-5 py-[72px] min-[761px]:py-[112px]">
            <ul className="grid gap-6 min-[761px]:grid-cols-3 min-[761px]:gap-8">
              {landing.trust.items.map((item) => (
                <li key={item} className="flex min-w-0 items-center gap-3 text-[15px] font-semibold text-ink">
                  <TrustIcon />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <Band id="faq" heading={landing.faq.heading} tone="white">
          <div className="welcome-faq mx-auto max-w-[760px] divide-y divide-line border-y border-line">
            {landing.faq.items.map((item, index) => (
              <details key={item.question} open={index === 0} className="group">
                <summary className={`flex cursor-pointer items-center justify-between gap-4 py-5 text-left text-base font-semibold text-ink ${focusRing}`}>
                  {item.question}
                  <span aria-hidden="true" className="text-ink3 transition group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="pb-5 text-sm leading-6 text-ink2">{item.answer}</p>
              </details>
            ))}
          </div>
        </Band>

        <section id="early-access" aria-labelledby="cta-heading" className="welcome-reveal scroll-mt-20 bg-[radial-gradient(120%_90%_at_0%_0%,#13734c_0%,var(--g800)_45%,var(--g900)_100%)] text-white">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-[72px] min-[761px]:py-[112px] min-[761px]:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
            <div className="min-w-0">
              <h2 id="cta-heading" className={`${headingClass} text-white`}>
                {landing.cta.heading}
              </h2>
              <p className="mt-4 max-w-xl text-base leading-7 text-[#bfe0cf]">{landing.cta.subhead}</p>
            </div>
            <div className="rounded-2xl bg-white p-5 text-ink shadow-[0_24px_60px_rgba(0,0,0,.25)] sm:p-6">
              <EarlyAccessForm />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-5 py-6 min-[761px]:flex-row min-[761px]:items-center min-[761px]:justify-between">
          <p className="text-sm text-ink2">
            <span className="font-semibold text-ink">Mini CRM</span>
            <span className="mx-2 text-ink3" aria-hidden="true">
              ·
            </span>
            {landing.footer}
          </p>
          <span className="flex items-center gap-4">
            <Link href="/privacy" className={`text-sm font-semibold text-g600 ${focusRing}`}>
              {landing.privacy}
            </Link>
            <Link href="/login" data-event="cta_sign_in_footer" className={`text-sm font-semibold text-g600 ${focusRing}`}>
              {landing.signIn}
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}

function Band({
  id,
  heading,
  tone,
  children,
}: {
  id: string;
  heading: string;
  tone: "white" | "page";
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className={`welcome-reveal scroll-mt-20 ${tone === "white" ? "bg-white" : "bg-page"}`}>
      <div className="mx-auto w-full max-w-6xl px-5 py-[72px] min-[761px]:py-[112px]">
        <h2 id={`${id}-heading`} className={`${headingClass} text-ink`}>
          {heading}
        </h2>
        <div className="mt-8 min-[761px]:mt-12">{children}</div>
      </div>
    </section>
  );
}

function Comparison() {
  const { columns, rows } = landing.comparison;
  return (
    <>
      <div className="grid gap-4 min-[761px]:hidden">
        {columns.map((column, columnIndex) => (
          <article key={column} className={`rounded-2xl p-5 ${columnIndex === 2 ? "bg-g50" : "bg-page"}`}>
            <h3 className="text-base font-semibold text-ink">{column}</h3>
            <dl className="mt-4 grid gap-3">
              {rows.map((row) => (
                <div key={row.feature} className="grid gap-0.5 text-sm">
                  <dt className="text-ink2">{row.feature}</dt>
                  <dd className={cellClass(columnIndex, row.cells[columnIndex])}>{row.cells[columnIndex]}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
      <div className="hidden overflow-hidden rounded-2xl border border-line min-[761px]:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className="w-[28%] px-4 py-4" />
              {columns.map((column, index) => (
                <th
                  key={column}
                  scope="col"
                  className={`px-4 py-4 align-bottom font-semibold text-ink ${index === 2 ? "bg-g50" : ""}`}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.feature} className="border-b border-line last:border-b-0">
                <th scope="row" className="px-4 py-4 font-medium text-ink">
                  {row.feature}
                </th>
                {row.cells.map((cell, index) => (
                  <td key={`${row.feature}-${index}`} className={`px-4 py-4 ${index === 2 ? "bg-g50" : ""} ${cellClass(index, cell)}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function cellClass(columnIndex: number, value: string) {
  if (columnIndex === 2 && value === "Yes") return "font-semibold text-g600";
  if (columnIndex === 2) return "font-medium text-ink";
  return "text-ink2";
}

function TrustIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0 text-g600">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 12.5l2.5 2.5L16 9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
