const DAY_MS = 24 * 60 * 60 * 1000;

/** Start of each of the last `days` days, oldest first, ending with today. */
export function lastDays(now: Date, days = 7): number[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Array.from({ length: days }, (_, index) => today - (days - 1 - index) * DAY_MS);
}

/** Adds up `amount` per day for the entries whose time falls on one of `dayStarts`. */
export function sumPerDay(
  dayStarts: number[],
  entries: { at: string; amount?: number }[],
): number[] {
  return dayStarts.map((start) =>
    entries.reduce((sum, entry) => {
      const time = new Date(entry.at).getTime();
      return time >= start && time < start + DAY_MS ? sum + (entry.amount ?? 1) : sum;
    }, 0),
  );
}

/** How many of the given periods overlap each day. */
export function countPerDay(
  dayStarts: number[],
  periods: { from: string; to: string }[],
): number[] {
  return dayStarts.map(
    (start) =>
      periods.filter(
        (period) =>
          new Date(period.from).getTime() < start + DAY_MS && new Date(period.to).getTime() > start,
      ).length,
  );
}

/** A small trend line for the last days; flat when nothing happened. */
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const width = 120;
  const height = 36;
  const pad = 3;
  const max = Math.max(...values, 0);
  const step = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  const points = values.map((value, index) => {
    const x = pad + index * step;
    const y = max > 0 ? height - pad - (value / max) * (height - pad * 2) : height - pad;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const last = points[points.length - 1]?.split(",") ?? ["0", "0"];

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      className="h-9 w-28 shrink-0 text-primary"
    >
      <polygon
        points={`${pad},${height - pad} ${points.join(" ")} ${width - pad},${height - pad}`}
        fill="currentColor"
        opacity="0.12"
      />
      <polyline
        points={points.join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last[0]} cy={last[1]} r="2.5" fill="currentColor" />
    </svg>
  );
}
