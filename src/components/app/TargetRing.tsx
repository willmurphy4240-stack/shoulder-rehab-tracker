/** A single activity ring in the bento style: progress toward the weekly target. */
export function TargetRing({ value, target, size = 84 }: { value: number; target: number; size?: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const pct = target > 0 ? Math.min(1, value / target) : 0;
  return (
    <svg viewBox="0 0 84 84" width={size} height={size} role="img" aria-label={`${value} of ${target} sessions`}>
      <circle cx="42" cy="42" r={r} fill="none" stroke="var(--accent)" strokeWidth="9" />
      <circle
        cx="42"
        cy="42"
        r={r}
        fill="none"
        stroke="var(--lime)"
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={`${pct * c} ${c}`}
        transform="rotate(-90 42 42)"
        style={{ filter: "drop-shadow(0 0 3px color-mix(in srgb, var(--lime) 50%, transparent))" }}
      />
      <text x="42" y="40" textAnchor="middle" className="fill-foreground" fontSize="20" fontWeight="700">
        {value}
      </text>
      <text x="42" y="56" textAnchor="middle" className="fill-muted-foreground" fontSize="10">
        of {target}
      </text>
    </svg>
  );
}
