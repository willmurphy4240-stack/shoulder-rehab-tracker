import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Band, Load } from "@/lib/types";

export function Card({
  title,
  action,
  children,
  className,
  label,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <section aria-label={label} className={cn("bento-card p-5", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-[17px] font-bold tracking-[-0.02em]">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-4 flex items-end justify-between gap-3 px-1">
      <div>
        <h1 className="text-[26px] font-bold leading-tight tracking-[-0.03em]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function Button({
  variant = "secondary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
        variant === "primary" && "bg-primary text-primary-foreground hover:brightness-110",
        variant === "secondary" && "border border-border bg-secondary text-secondary-foreground hover:border-foreground/20",
        variant === "ghost" && "text-muted-foreground hover:text-foreground",
        variant === "danger" && "border border-destructive/40 text-destructive hover:bg-destructive/10",
        className,
      )}
    />
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

/** Tap-friendly 0..max picker (pain 0-10, reps in reserve 0-5). */
export function Scale({
  value,
  onChange,
  max,
  label,
  danger = false,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  max: number;
  label: string;
  danger?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {Array.from({ length: max + 1 }, (_, n) => {
        const active = value === n;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(active ? undefined : n)}
            className={cn(
              "h-9 min-w-9 rounded-full border text-sm font-semibold tabular-nums transition-colors",
              active
                ? danger && n >= 5
                  ? "border-pink bg-pink text-white"
                  : "border-primary bg-primary text-primary-foreground"
                : "border-border bg-secondary text-secondary-foreground",
            )}
          >
            {n}
          </button>
        );
      })}
    </div>
  );
}

export function NumberInput({
  value,
  onChange,
  min = 0,
  step = 1,
  placeholder,
  ariaLabel,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  min?: number;
  step?: number;
  placeholder?: string;
  ariaLabel?: string;
}) {
  return (
    <input
      type="number"
      inputMode={step < 1 ? "decimal" : "numeric"}
      className="field tabular-nums"
      value={value ?? ""}
      min={min}
      step={step}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={(e) => {
        const raw = e.target.value;
        if (raw === "") return onChange(undefined);
        const n = Number(raw);
        if (Number.isFinite(n)) onChange(n);
      }}
    />
  );
}

/** Band color, pounds, or bodyweight. */
export function LoadInput({ value, onChange, bands, label }: { value: Load; onChange: (l: Load) => void; bands: Band[]; label: string }) {
  const mode = value.kind;
  return (
    <div className="space-y-2" aria-label={label} role="group">
      <div className="flex gap-1.5">
        {(["band", "lb", "none"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() =>
              onChange(k === "band" ? { kind: "band", color: bands[0]?.color ?? "Yellow" } : k === "lb" ? { kind: "lb", value: 5 } : { kind: "none" })
            }
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-semibold",
              mode === k ? "border-primary bg-accent text-accent-foreground" : "border-border bg-secondary text-secondary-foreground",
            )}
          >
            {k === "band" ? "Band" : k === "lb" ? "Weight (lb)" : "None"}
          </button>
        ))}
      </div>
      {mode === "band" && (
        <div className="flex flex-wrap gap-1.5">
          {bands.map((b) => {
            const active = value.kind === "band" && value.color === b.color;
            return (
              <button
                key={b.color}
                type="button"
                onClick={() => onChange({ kind: "band", color: b.color })}
                aria-pressed={active}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold",
                  active ? "border-primary ring-2 ring-primary/50" : "border-border",
                )}
              >
                <span className="h-3 w-3 rounded-full border border-black/20" style={{ background: b.hex }} />
                {b.color}
              </button>
            );
          })}
        </div>
      )}
      {mode === "lb" && (
        <NumberInput
          value={value.kind === "lb" ? value.value : undefined}
          onChange={(v) => onChange({ kind: "lb", value: v ?? 0 })}
          step={0.5}
          ariaLabel={`${label} in pounds`}
        />
      )}
    </div>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bento-card max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-b-[16px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-muted-foreground hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{children}</p>;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-full border px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.06em]",
            value === o.value ? "border-primary bg-accent text-accent-foreground" : "border-border bg-secondary text-secondary-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
