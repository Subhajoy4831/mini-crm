import { landing } from "@/content/landing";
import { Avatar, StageBadge } from "@/components/ui";

const STAT_TONES = {
  danger: "text-[#c23b3b]",
  emerald: "text-g600",
  sky: "text-[#2f5fd0]",
  amber: "text-[#b26a00]",
} as const;

export function WorkListPreview() {
  const example = landing.example;
  const overdue = example.due.find((row) => row.overdue) ?? example.due[0];
  const waiting = example.waiting[0];
  const unassigned = example.unassigned[0];

  return (
    <figure className="min-w-0">
      <div className="min-w-0 rounded-[28px] bg-[radial-gradient(80%_80%_at_50%_40%,var(--g100),transparent_72%)] p-3 sm:p-5">
        <div
          aria-hidden="true"
          className="overflow-hidden rounded-2xl bg-white shadow-[0_28px_70px_rgba(6,48,31,.16)]"
        >
          <div className="px-4 pt-4 pb-3">
            <p className="text-sm font-semibold text-ink">{example.title}</p>
            <p className="mt-0.5 text-xs text-ink3">{example.subtitle}</p>
          </div>

          <div className="grid grid-cols-2 gap-2 px-3 pb-3">
            {example.stats.map((stat) => (
              <div key={stat.label} className="min-w-0 rounded-xl bg-page px-3 py-2.5">
                <p className="text-[11px] leading-4 font-medium text-ink2">{stat.label}</p>
                <p className={`mt-1 text-xl font-semibold tabular-nums tracking-tight ${STAT_TONES[stat.tone]}`}>
                  {stat.value}
                </p>
                <p className="mt-0.5 text-[11px] leading-4 text-ink3">{stat.hint}</p>
              </div>
            ))}
          </div>

          <ul className="divide-y divide-[#eef2ef] border-t border-[#eef2ef]">
            <li className="flex min-w-0 items-center gap-3 px-4 py-3">
              <Avatar label={overdue.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{overdue.name}</p>
                <p className="truncate text-xs text-ink2">{overdue.detail}</p>
              </div>
              <span className="shrink-0 rounded-full bg-[#fdecec] px-2 py-0.5 text-[11px] font-semibold text-[#c23b3b]">
                {example.overdue}
              </span>
            </li>
            <li className="flex min-w-0 items-center gap-3 px-4 py-3">
              <Avatar label={waiting.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{waiting.name}</p>
                <p className="truncate text-xs text-ink2">{waiting.detail}</p>
              </div>
              <span className="shrink-0 rounded-full bg-g50 px-2 py-0.5 text-[11px] font-semibold text-g600">
                {example.reply}
              </span>
            </li>
            <li className="flex min-w-0 items-center gap-3 px-4 py-3">
              <Avatar label={unassigned.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{unassigned.name}</p>
                <p className="truncate text-xs tabular-nums text-ink2">{unassigned.phone}</p>
              </div>
              <span className="shrink-0">
                <StageBadge stage={unassigned.stage} />
              </span>
            </li>
          </ul>
        </div>
      </div>
      <figcaption className="mt-3 text-xs leading-5 text-ink3">
        {example.caption} {example.note}
      </figcaption>
    </figure>
  );
}
