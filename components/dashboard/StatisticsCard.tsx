import type { Icon } from "@phosphor-icons/react";

export function StatisticsCard({
  title,
  icon: IconComponent,
  color,
  value,
  hint,
}: {
  title: string;
  icon: Icon;
  color: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="hunter-card flex min-h-[88px] items-center gap-2.5 px-3 py-3 sm:min-h-[104px] sm:gap-4 sm:px-5 sm:py-4">
      <span
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl sm:h-12 sm:w-12 sm:rounded-2xl"
        style={{ background: `${color}1f`, color, boxShadow: `inset 0 0 0 1px ${color}33` }}
      >
        <IconComponent size={23} weight="regular" aria-hidden="true" className="sm:hidden" />
        <IconComponent size={27} weight="regular" aria-hidden="true" className="hidden sm:block" />
      </span>
      <div className="min-w-0">
        <p className="text-[17px] leading-tight font-extrabold tracking-tight text-ink sm:text-2xl">{value}</p>
        <p className="mt-1 text-[11px] leading-tight font-medium text-[#B9BDD4] sm:text-[13px]">{title}</p>
        {hint ? <p className="truncate text-[11px] text-[#8B90AA]">{hint}</p> : null}
      </div>
    </div>
  );
}
