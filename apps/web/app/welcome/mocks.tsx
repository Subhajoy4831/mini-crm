import { CheckIcon, ClockIcon, HomeIcon, SendIcon, SparklesIcon } from "@/components/icons";
import { Avatar, StageBadge } from "@/components/ui";
import { landing } from "@/content/landing";

const example = landing.example;

export function ProblemSnippet({ index }: { index: number }) {
  if (index === 0) {
    return (
      <Snippet>
        <div className="flex flex-col gap-2">
          <OutBubble name="Riya">Thursday at 4 works.</OutBubble>
          <OutBubble name="Aman">Friday morning is free.</OutBubble>
        </div>
      </Snippet>
    );
  }
  if (index === 1) {
    return (
      <Snippet>
        <InBubble>Call me Thursday</InBubble>
        <p className="mt-1.5 text-[11px] text-ink3/70">Tue · 6:12 PM</p>
      </Snippet>
    );
  }
  return (
    <Snippet>
      <div className="flex items-end justify-between gap-3">
        <InBubble>Is the Saturday slot still open?</InBubble>
        <span className="shrink-0 pb-1 text-[11px] font-medium text-ink2">12:41 PM</span>
      </div>
    </Snippet>
  );
}

export function InboxMock() {
  const rows = [
    { name: example.waiting[0].name, preview: example.waiting[0].detail, waiting: true, active: true },
    { name: example.due[0].name, preview: example.due[0].detail, waiting: false, active: false },
    { name: example.unassigned[0].name, preview: example.unassigned[0].phone, waiting: false, active: false },
  ];

  return (
    <div aria-hidden="true" className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_18px_50px_rgba(6,48,31,.08)]">
      <div className="grid min-w-0 min-[520px]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="min-w-0 border-line min-[520px]:border-r">
          <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
            <p className="text-sm font-semibold text-ink">Inbox</p>
            <span className="rounded-md bg-g50 px-2 py-1 text-[11px] font-semibold text-g600">Needs reply</span>
          </div>
          <ul className="divide-y divide-[#eef2ef]">
            {rows.map((row) => (
              <li key={row.name} className={`flex min-w-0 items-start gap-2.5 px-3 py-2.5 ${row.active ? "bg-g50" : ""}`}>
                <Avatar label={row.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-[13px] ${row.waiting ? "font-semibold text-ink" : "font-medium text-ink"}`}>
                    {row.name}
                  </p>
                  <p className="truncate text-[12px] text-ink3">{row.preview}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex min-w-0 flex-col gap-2 bg-page px-3 py-3">
          <p className="truncate text-[13px] font-semibold text-ink">{example.waiting[0].name}</p>
          <InBubble>{example.waiting[0].detail}</InBubble>
          <OutBubble name="You">I can check that slot and reply shortly.</OutBubble>
        </div>
      </div>
    </div>
  );
}

export function NoteMock() {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-2xl border border-line bg-white px-4 py-5 shadow-[0_24px_60px_rgba(6,48,31,.12)] sm:px-6 sm:py-6"
    >
      <div className="mx-auto flex w-full max-w-md flex-col gap-3">
        <InBubble>Can we do Thursday?</InBubble>
        <div className="w-full rounded-[10px] border border-dashed border-[#e8cf73] bg-[#fff7db] px-3 py-2.5 text-[13px] leading-5 text-[#5d4a00]">
          <p className="mb-1 text-[10.5px] font-semibold tracking-[0.04em] text-[#9a7b00] uppercase">Note · Riya</p>
          Promised Thursday at 4. Don&apos;t offer Friday.
        </div>
        <OutBubble name="Riya">Thursday at 4 is confirmed.</OutBubble>
      </div>
    </div>
  );
}

export function ContactsMock() {
  const rows = [
    { name: example.unassigned[0].name, stage: "new", owner: "Riya" },
    { name: example.waiting[0].name, stage: "in_talks", owner: "Aman" },
    { name: example.due[0].name, stage: "won", owner: "Riya" },
  ];

  return (
    <div aria-hidden="true" className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_18px_50px_rgba(6,48,31,.08)]">
      <div className="flex flex-wrap gap-2 border-b border-line px-3 py-3">
        {["Stage", "Assignee", "Tag"].map((label) => (
          <span key={label} className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-ink2">
            {label}
          </span>
        ))}
      </div>
      <ul className="divide-y divide-[#eef2ef]">
        {rows.map((row) => (
          <li key={row.name} className="flex min-w-0 items-center gap-3 px-3 py-3">
            <Avatar label={row.name} size="sm" />
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{row.name}</p>
            <StageBadge stage={row.stage} />
            <Avatar label={row.owner} size="sm" />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CompactFeatures() {
  const items = [
    { title: "Home is the work, not a report.", icon: HomeIcon },
    { title: "A draft you can throw away.", icon: SparklesIcon },
    { title: "A reminder with a time, and a reply you can reuse.", icon: ClockIcon },
  ].map((entry) => ({
    ...entry,
    body: landing.features.items.find((item) => item.title === entry.title)?.body ?? "",
  }));

  return (
    <ul className="grid gap-8 min-[761px]:grid-cols-3">
      {items.map((item) => (
        <li key={item.title} className="min-w-0">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-g100 text-g600">
            <item.icon className="h-5 w-5" />
          </span>
          <h3 className="mt-4 text-base font-semibold tracking-[-0.01em] text-ink">{item.title}</h3>
          <p className="mt-2 text-sm leading-6 text-ink2">{item.body}</p>
        </li>
      ))}
    </ul>
  );
}

export function AiMock() {
  return (
    <div aria-hidden="true" className="flex min-w-0 flex-col gap-3">
      <div className="overflow-hidden rounded-2xl bg-white p-4 text-ink shadow-[0_18px_50px_rgba(0,0,0,.18)]">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cfe9db] bg-g50 px-2.5 py-1 text-[12px] font-semibold text-g600">
          ✦ Draft reply
        </span>
        <div className="mt-3 rounded-xl border border-g500 bg-g50 px-3 py-3 text-sm leading-6 text-ink">
          Thursday at 4 still works. I can send the appointment time.
        </div>
        <div className="mt-3 flex justify-end">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-g600 px-3.5 py-2 text-sm font-semibold text-white">
            <SendIcon className="h-4 w-4" />
            Send
          </span>
        </div>
      </div>
      <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-sm leading-6 text-white">
        <p>
          <span className="font-semibold text-[#7ff0b4]">Wants:</span> a Saturday slot
        </p>
        <p>
          <span className="font-semibold text-[#7ff0b4]">Promised:</span> the Thursday appointment time
        </p>
        <p>
          <span className="font-semibold text-[#7ff0b4]">Open:</span> confirm the evening batch
        </p>
      </div>
    </div>
  );
}

export function AiCallout() {
  return (
    <div className="mt-8 flex items-start gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-3.5 text-white">
      <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#7ff0b4]" />
      <p className="text-sm leading-6 font-medium">{landing.ai.close}</p>
    </div>
  );
}

function Snippet({ children }: { children: React.ReactNode }) {
  return (
    <div aria-hidden="true" className="mb-5 overflow-hidden rounded-xl bg-page px-3 py-3">
      {children}
    </div>
  );
}

function InBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-[88%] rounded-2xl rounded-bl-md border border-line bg-white px-3 py-2 text-[13px] leading-5 text-ink shadow-2xs">
      {children}
    </div>
  );
}

function OutBubble({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="ml-auto max-w-[88%]">
      <div className="rounded-2xl rounded-br-md bg-g600 px-3 py-2 text-[13px] leading-5 text-white">{children}</div>
      <p className="mt-1 text-right text-[10px] text-ink3">{name}</p>
    </div>
  );
}
