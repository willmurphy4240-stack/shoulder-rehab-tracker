import { Delete } from "lucide-react";
import { useEffect } from "react";
import type { Band, Load } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface KeypadProps {
  title: string;
  hint: string;
  weight: boolean;
  load?: Load;
  bands: Band[];
  nextLabel: string;
  onDigit: (key: string) => void;
  onBackspace: () => void;
  onStep: (by: number) => void;
  onLoad: (load: Load) => void;
  onNext: () => void;
  onClose: () => void;
}

/** Docked number pad for the set boxes. A laptop's keyboard works too. */
export function Keypad(p: KeypadProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (/^[0-9.]$/.test(e.key)) p.onDigit(e.key);
      else if (e.key === "Backspace") p.onBackspace();
      else if (e.key === "Enter") p.onNext();
      else if (e.key === "ArrowUp") p.onStep(1);
      else if (e.key === "ArrowDown") p.onStep(-1);
      else if (e.key === "Escape") p.onClose();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const key = "h-[50px] border border-border bg-card text-xl font-medium tabular-nums active:bg-secondary";
  const digit = (d: string) => (
    <button key={d} type="button" className={key} onClick={() => p.onDigit(d)}>
      {d}
    </button>
  );

  return (
    <div role="group" aria-label="Number pad" className="no-print fixed inset-x-0 bottom-0 z-40 border-t-2 border-foreground bg-background pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-[560px] px-3 pt-2 pb-3">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm">
            <strong>{p.title}</strong> <span className="text-muted-foreground">{p.hint}</span>
          </p>
          <button type="button" className="min-h-11 shrink-0 px-2 text-sm font-semibold underline underline-offset-4" onClick={p.onClose}>
            Close
          </button>
        </div>
        {p.weight && (
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-2" role="group" aria-label="Band or bodyweight">
            <button
              type="button"
              aria-pressed={p.load?.kind === "none"}
              className={cn("h-10 shrink-0 border px-3 text-sm", p.load?.kind === "none" ? "border-foreground font-semibold" : "border-border")}
              onClick={() => p.onLoad({ kind: "none" })}
            >
              Bodyweight
            </button>
            {p.bands.map((b) => {
              const active = p.load?.kind === "band" && p.load.color === b.color;
              return (
                <button
                  key={b.color}
                  type="button"
                  aria-pressed={active}
                  className={cn("flex h-10 shrink-0 items-center gap-1.5 border px-3 text-sm", active ? "border-foreground font-semibold" : "border-border")}
                  onClick={() => p.onLoad({ kind: "band", color: b.color })}
                >
                  <span className="h-3 w-3 rounded-full border border-black/20" style={{ background: b.hex }} />
                  {b.color}
                </button>
              );
            })}
          </div>
        )}
        <div className="grid grid-cols-4 gap-1.5">
          {["1", "2", "3"].map(digit)}
          <button type="button" className={key} onClick={() => p.onStep(1)} aria-label="Add one">
            +1
          </button>
          {["4", "5", "6"].map(digit)}
          <button type="button" className={key} onClick={() => p.onStep(-1)} aria-label="Subtract one">
            −1
          </button>
          {["7", "8", "9"].map(digit)}
          <button type="button" className="row-span-2 bg-primary px-1 text-sm font-semibold text-primary-foreground active:opacity-80" onClick={p.onNext}>
            {p.nextLabel}
          </button>
          {p.weight ? digit(".") : <span />}
          {digit("0")}
          <button type="button" className={cn(key, "flex items-center justify-center")} onClick={p.onBackspace} aria-label="Delete">
            <Delete className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
