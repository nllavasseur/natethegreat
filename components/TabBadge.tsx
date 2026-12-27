// A red count on one of the tabs at the top.
export default function TabBadge({ count, label }: { count: number; label: string }) {
  return count ? (
    <span role="status" aria-label={`${count} ${label}${count === 1 ? "" : "s"}`} className="absolute -right-3 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-[rgb(230,50,50)] px-1 text-[11px] font-black leading-none text-white">{count}</span>
  ) : null;
}
