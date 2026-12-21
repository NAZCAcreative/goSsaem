/** How many are waiting, on the corner of an icon button: the number itself up to 99, then "99+". Nothing when there are none. */
export function CountBadge({ count, label }: { count: number; label?: string }) {
  if (!(count > 0)) return null;
  return <span data-count-badge="" aria-label={label} className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-error px-1 text-[11px] font-bold leading-none text-white ring-2 ring-white">{count > 99 ? '99+' : count}</span>;
}
