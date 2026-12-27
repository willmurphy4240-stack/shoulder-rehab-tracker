import { Check, Plus } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Keypad } from "@/components/app/Keypad";
import { Button, Field, Modal, Scale } from "@/components/app/ui";
import {
  amountName,
  canFill,
  columnCount,
  fillFromTarget,
  isDone,
  nextCell,
  recordedSets,
  setValue,
  suggestion,
  usesWeight,
  writtenRows,
  type Cell,
  type PlannerRow,
} from "@/lib/planner";
import { formatDate } from "@/lib/dates";
import { bestSet, compareBest } from "@/lib/plan";
import { amountOf, amountPatch, isDistance, loadLabel, setLabel, UNIT_SHORT } from "@/lib/stats";
import type { Band, Load, Measure, SetRecord } from "@/lib/types";
import { cn } from "@/lib/utils";

/** The set table for one part of the day, with its number pad and exercise details. */
export function SetSheet({
  rows,
  onChange,
  bands,
  active,
  onActive,
  locked = false,
  swapsFor,
  onSwap,
  onAdd,
  inPlan,
  onPlanChange,
  onMeasure,
}: {
  rows: PlannerRow[];
  onChange: (rows: PlannerRow[]) => void;
  bands: Band[];
  /** Only one sheet on the page has its number pad open */
  active: boolean;
  onActive: (open: boolean) => void;
  /** An upcoming day: exercises can be changed, but nothing recorded */
  locked?: boolean;
  swapsFor: (name: string) => string[];
  onSwap: (index: number, name: string, always: boolean) => void;
  /** Shows the picker; call `add` with the new row */
  onAdd: (close: () => void) => ReactNode;
  inPlan: (name: string) => boolean;
  onPlanChange: (index: number, keep: boolean) => void;
  onMeasure: (index: number, measure: Measure) => void;
}) {
  const sheet = useId();
  const [openCell, setCell] = useState<Cell | null>(null);
  /** Digits typed in the open box; null until something is typed */
  const [typed, setTyped] = useState<string | null>(null);
  const [details, setDetails] = useState<number | null>(null);
  /** The replacement being picked in the details */
  const [swapTo, setSwapTo] = useState("");
  const [adding, setAdding] = useState(false);
  const cell = active && openCell && rows[openCell.row] ? openCell : null;

  const patchRow = (i: number, fn: (r: PlannerRow) => PlannerRow) => onChange(rows.map((r, j) => (j === i ? fn(r) : r)));

  function open(next: Cell | null) {
    setCell(next);
    setTyped(null);
    onActive(next !== null);
    if (next)
      requestAnimationFrame(() =>
        document.getElementById(`${sheet}-${next.row}-${next.set}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      );
  }

  const activeRow = cell ? rows[cell.row] : undefined;
  const measure = activeRow?.measure ?? "reps";
  const activeSet = cell && activeRow ? activeRow.sets[cell.set] : undefined;
  const hint = cell && activeRow ? suggestion(activeRow, cell.set) : {};
  const upcoming = cell ? nextCell(rows, cell) : null;

  function writeNumber(text: string) {
    if (!cell) return;
    setTyped(text);
    const n = text === "" || text === "." ? undefined : Number(text);
    patchRow(cell.row, (r) =>
      setValue(r, cell.set, cell.field === "load" ? { load: n === undefined ? undefined : { kind: "lb", value: n } } : amountPatch(measure, n)),
    );
  }

  function currentNumber(withHint: boolean): number | undefined {
    if (cell?.field === "load") {
      const load = activeSet?.load ?? (withHint ? hint.load : undefined);
      return load?.kind === "lb" ? load.value : undefined;
    }
    return amountOf(activeSet, measure) ?? (withHint ? amountOf(hint, measure) : undefined);
  }

  function onDigit(d: string) {
    const isWeight = cell?.field === "load";
    if (d === "." && (!isWeight || typed?.includes("."))) return;
    const text = `${typed ?? ""}${d}`;
    if (text.replace(".", "").length > (isWeight || isDistance(measure) ? 4 : 3)) return;
    writeNumber(text.replace(/^0+(?=\d)/, ""));
  }

  function onNext() {
    if (!cell) return;
    let next = rows;
    const value = cell.field === "load" ? activeSet?.load : amountOf(activeSet, measure);
    const grey = cell.field === "load" ? hint.load : amountOf(hint, measure);
    // An untouched box takes the grey value. One that was just cleared stays blank.
    if (value === undefined && grey !== undefined && typed === null) {
      next = rows.map((r, i) => (i === cell.row ? setValue(r, cell.set, cell.field === "load" ? { load: hint.load } : amountPatch(measure, amountOf(hint, measure))) : r));
      onChange(next);
    }
    open(nextCell(next, cell));
  }

  function tick(i: number) {
    const row = rows[i];
    if (isDone(row)) {
      // Only undo a tick that added nothing new, so real numbers are never wiped by a stray tap.
      if (canFill(row) && JSON.stringify(fillFromTarget({ ...row, sets: [] }).sets) === JSON.stringify(row.sets)) patchRow(i, (r) => ({ ...r, sets: [] }));
      else setDetails(i);
    } else if (canFill(row)) {
      patchRow(i, fillFromTarget);
      open(null);
    } else open({ row: i, set: 0, field: usesWeight(row.measure) ? "load" : "amount" });
  }

  const detail = details !== null ? rows[details] : undefined;

  return (
    <div className={cn(cell && "pb-[340px]")}>
      {rows.map((row, i) => (
        <ExerciseRow
          key={`${i}-${row.name}`}
          sheet={sheet}
          index={i}
          row={row}
          bands={bands}
          cell={cell?.row === i ? cell : null}
          typed={typed}
          locked={locked}
          onTick={() => tick(i)}
          onDetails={() => {
            open(null);
            setSwapTo("");
            setDetails(i);
          }}
          onCell={(set, field) => open({ row: i, set, field })}
        />
      ))}

      <button
        type="button"
        className="flex min-h-12 w-full items-center gap-2 border-b border-border text-left text-[15px] font-medium"
        onClick={() => {
          open(null);
          setAdding(true);
        }}
      >
        <Plus className="h-4 w-4" /> Add exercise
      </button>

      {cell && activeRow && (
        <Keypad
          title={`Set ${cell.set + 1} ${cell.field === "load" ? "weight" : isDistance(measure) ? measure : amountName(measure)}`}
          hint={activeRow.name}
          weight={cell.field === "load"}
          load={activeSet?.load}
          bands={bands}
          nextLabel={upcoming ? "Next" : "Done"}
          onDigit={onDigit}
          onBackspace={() => writeNumber((typed ?? String(currentNumber(false) ?? "")).slice(0, -1))}
          onStep={(by) => writeNumber(String(Math.max(0, (currentNumber(true) ?? 0) + by)))}
          onLoad={(load) => {
            const next = rows.map((r, i) => (i === cell.row ? setValue(r, cell.set, { load }) : r));
            onChange(next);
            open(nextCell(next, cell));
          }}
          onNext={onNext}
          onClose={() => open(null)}
        />
      )}

      <Modal open={detail !== undefined} onClose={() => setDetails(null)} title={detail?.name ?? ""}>
        {detail && details !== null && (
          <div className="space-y-5">
            <Swap
              name={swapTo}
              onName={setSwapTo}
              keeps={writtenRows([detail]).length > 0 ? detail.name : null}
              options={swapsFor(detail.name).filter((o) => !rows.some((r) => r.name === o))}
              locked={locked}
              onSwap={(always) => {
                onSwap(details, swapTo.trim(), always);
                setDetails(null);
              }}
            />
            {/* While a replacement is picked, only its two buttons show, so nothing else can be tapped by mistake. */}
            {!swapTo.trim() && (
              <>
            <div>
              <span className="label">Count it in</span>
              <div className="flex flex-wrap gap-2">
                {(["load", "yards", "meters", "feet", "seconds"] as const).map((m) => {
                  const on = detail.measure === m || (m === "load" && detail.measure === "reps");
                  return (
                    <button key={m} type="button" aria-pressed={on} className={cn("min-h-10 border px-3 text-sm", on ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-border")} onClick={() => !on && onMeasure(details, m)}>
                      {m === "load" ? "Reps" : m[0].toUpperCase() + m.slice(1)}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">Used from now on. Workouts on other days keep what you recorded.</p>
            </div>
            {!locked && (
              <>
            <div>
              <span className="label">Shoulder pain during (0 to 10)</span>
              <Scale value={detail.pain} onChange={(pain) => patchRow(details, (r) => ({ ...r, pain }))} max={10} label="Pain during exercise" danger />
            </div>
            <div>
              <span className="label">Reps left in the tank (0 to 5)</span>
              <Scale value={detail.rir} onChange={(rir) => patchRow(details, (r) => ({ ...r, rir }))} max={5} label="Reps in reserve" />
            </div>
            <Field label="Note">
              <input className="field" value={detail.note ?? ""} onChange={(e) => patchRow(details, (r) => ({ ...r, note: e.target.value || undefined }))} />
            </Field>
              </>
            )}
            <label className="flex min-h-11 items-center gap-3 text-[15px]">
              <input type="checkbox" className="h-5 w-5 accent-[var(--primary)]" checked={inPlan(detail.name)} onChange={(e) => onPlanChange(details, e.target.checked)} />
              Do this every week
            </label>
            <div className="flex gap-2">
              <Button
                variant="danger"
                onClick={() => {
                  if (recordedSets(detail).length && !window.confirm("Remove this exercise and its sets from this page?")) return;
                  onChange(rows.filter((_, j) => j !== details));
                  setDetails(null);
                }}
              >
                {locked ? "Skip this day" : "Skip today"}
              </Button>
              <Button variant="primary" className="flex-1" onClick={() => setDetails(null)}>
                Done
              </Button>
            </div>
              </>
            )}
          </div>
        )}
      </Modal>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add exercise">
        {onAdd(() => setAdding(false))}
      </Modal>
    </div>
  );
}

function Swap({ name, onName, options, keeps, locked, onSwap }: { name: string; onName: (name: string) => void; options: string[]; keeps: string | null; locked: boolean; onSwap: (always: boolean) => void }) {
  return (
    <div>
      <span className="label">Swap for</span>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o} type="button" aria-pressed={name === o} className={cn("min-h-10 border px-3 text-sm", name === o ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-border")} onClick={() => onName(name === o ? "" : o)}>
            {o}
          </button>
        ))}
      </div>
      <input className="field" placeholder="Or type another exercise" aria-label="Another exercise" value={name} onChange={(e) => onName(e.target.value)} />
      {name.trim() && keeps && <p className="mt-3 text-sm text-muted-foreground">The sets you recorded for {keeps} stay on this page.</p>}
      {name.trim() && (
        <div className="mt-3 flex gap-2">
          <Button variant="primary" className="flex-1" onClick={() => onSwap(false)}>
            {locked ? "Just this day" : "Just today"}
          </Button>
          <Button className="flex-1" onClick={() => onSwap(true)}>
            From now on
          </Button>
        </div>
      )}
    </div>
  );
}

function LoadText({ load, bands }: { load: Load; bands: Band[] }) {
  if (load.kind === "none") return <>BW</>;
  if (load.kind === "lb")
    return (
      <>
        {load.value}
        <span className="ml-0.5 text-[11px] font-normal">lb</span>
      </>
    );
  return (
    <span className="flex min-w-0 items-center gap-1 text-[13px]">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/20" style={{ background: bands.find((b) => b.color === load.color)?.hex }} />
      <span className="truncate">{load.color}</span>
    </span>
  );
}

/** The set to beat, and whether today's already did. */
function ToBeat({ row }: { row: PlannerRow }) {
  const best = row.last && bestSet(row.last.sets, row.measure);
  if (!row.last || !best) return null;
  const change = compareBest(row.sets, row.last.sets, row.measure);
  const day = formatDate(row.last.date);
  return (
    <span className="mt-0.5 block text-[13px] font-normal leading-snug">
      {change === "up" ? <strong className="font-semibold">Up from {day}: </strong> : change === "same" ? <strong className="font-semibold">Matched {day}: </strong> : `Best on ${day}: `}
      {change === "up" && `${setLabel(bestSet(row.sets, row.measure)!, row.measure)}, was `}
      {setLabel(best, row.measure)}
      <span className="text-muted-foreground"> (all sets in small print)</span>
    </span>
  );
}

/** Last time's set in the space of a column, e.g. "250×8". */
function shortSet(s: SetRecord, measure: Measure): string | null {
  const amount = amountOf(s, measure);
  const weight = s.load?.kind === "lb" ? s.load.value : undefined;
  if (amount === undefined) return weight === undefined ? null : `${weight} lb`;
  return `${weight ? `${weight}×` : ""}${amount}${measure === "seconds" ? "s" : ""}`;
}

function ExerciseRow({
  sheet,
  index,
  row,
  bands,
  cell,
  typed,
  locked,
  onTick,
  onDetails,
  onCell,
}: {
  sheet: string;
  index: number;
  row: PlannerRow;
  bands: Band[];
  cell: Cell | null;
  typed: string | null;
  locked: boolean;
  onTick: () => void;
  onDetails: () => void;
  onCell: (set: number, field: "load" | "amount") => void;
}) {
  const { name } = row;
  const { measure } = row;
  const suffix = isDistance(measure) ? UNIT_SHORT[measure] : measure === "seconds" ? "s" : null;
  const done = isDone(row);

  return (
    <section aria-label={name} className="border-b border-foreground/60 md:grid md:grid-cols-[210px_minmax(0,1fr)]">
      <div className="flex items-center gap-1 md:border-r md:border-border md:pr-2">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={canFill(row) ? `${name}: did it as planned` : `${name}: start`}
          disabled={locked}
          className="-ml-2 flex h-12 w-10 shrink-0 items-center justify-center"
          onClick={onTick}
        >
          <span className={cn("flex h-5 w-5 items-center justify-center border border-foreground", done && "bg-primary text-primary-foreground")}>
            {done && <Check className="h-4 w-4" strokeWidth={2.5} />}
          </span>
        </button>
        <button type="button" className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 py-2 text-left md:flex-col md:items-start md:justify-center md:gap-0" onClick={onDetails}>
          <span className="min-w-0 text-[15px] font-semibold leading-tight">
            {name}
            {row.hint && <span className="mt-0.5 block text-[13px] font-normal leading-snug text-muted-foreground">{row.hint}</span>}
            <ToBeat row={row} />
          </span>
          <span className="shrink-0 text-[13px] text-muted-foreground underline decoration-border underline-offset-4">{row.pain === undefined ? "Swap / edit" : `Pain ${row.pain}`}</span>
        </button>
      </div>

      <div className="grid grid-cols-5 border-t border-border md:border-t-0">
        {Array.from({ length: columnCount(row) }, (_, set) => {
          const s = row.sets[set];
          const was = row.last?.sets[set] ? shortSet(row.last.sets[set], measure) : null;
          const planned = set < row.target.length || recordedSets(row).length > 0 ? suggestion(row, set) : {};
          // Only pencil in the sets that are planned; the rest stay blank paper.
          const grey = set < row.target.length ? planned : {};
          const box = (field: "load" | "amount") => {
            const active = cell?.set === set && cell.field === field;
            const typing = active && typed !== null;
            const value = field === "load" ? s?.load : amountOf(s, measure);
            const ghost = field === "load" ? grey.load : amountOf(grey, measure);
            const shown = value ?? ghost;
            const unit = field === "load" ? "weight" : amountName(measure);
            const spoken = shown === undefined ? "blank" : typeof shown === "number" ? shown : loadLabel(shown);
            return (
              <button
                type="button"
                disabled={locked}
                aria-label={`${name}, set ${set + 1} ${unit}: ${spoken}${value === undefined && ghost !== undefined ? " planned" : ""}`}
                className={cn(
                  "flex h-11 min-w-0 items-center justify-center px-1 text-[16px] tabular-nums",
                  field === "load" && "border-b border-border/70 md:border-r md:border-b-0",
                  value === undefined ? "text-ghost" : "font-semibold text-foreground",
                  active && "bg-accent outline-2 -outline-offset-2 outline-foreground",
                )}
                onClick={() => onCell(set, field)}
              >
                {typing ? (
                  typed
                ) : shown === undefined ? (
                  <span className="text-[11px] text-ghost">{field === "load" ? "wt" : measure === "seconds" ? "sec" : (suffix ?? "rep")}</span>
                ) : typeof shown === "number" ? (
                  <>
                    {shown}
                    {suffix && <span className="ml-0.5 text-[11px] font-normal">{suffix}</span>}
                  </>
                ) : (
                  <LoadText load={shown} bands={bands} />
                )}
              </button>
            );
          };
          return (
            <div
              key={set}
              id={`${sheet}-${index}-${set}`}
              className={cn("min-w-0 scroll-mt-40 scroll-mb-[350px]", set % 5 !== 0 && "border-l border-border", set >= 5 && "border-t border-border")}
            >
              <p className="border-b border-border/70 py-0.5 text-center text-[11px] text-muted-foreground">Set {set + 1}</p>
              <div className="grid md:grid-cols-2">
                {box("load")}
                {box("amount")}
              </div>
              {row.last && (
                <p className="min-h-5 border-t border-border/70 py-0.5 text-center text-[11px] leading-4 text-muted-foreground tabular-nums">
                  {was && (
                    <>
                      <span className="sr-only">Last time </span>{was}
                    </>
                  )}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
