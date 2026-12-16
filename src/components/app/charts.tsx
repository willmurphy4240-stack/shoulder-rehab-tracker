import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDate } from "@/lib/dates";
import type { ExercisePoint, PainPoint, RomPoint, StrengthPoint, WeeklySets } from "@/lib/stats";

const axis = { stroke: "var(--axis)", fontSize: 11, tickLine: false, axisLine: false } as const;
const grid = <CartesianGrid stroke="var(--grid)" vertical={false} />;
const tooltipStyle = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    color: "var(--popover-foreground)",
    fontSize: 12,
  },
  labelStyle: { color: "var(--muted-foreground)" },
};
const shortDate = (d: string) => formatDate(d);
const glow = { filter: "drop-shadow(0 0 3px color-mix(in srgb, var(--lime) 60%, transparent))" };

export function PainChart({ data }: { data: PainPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
        {grid}
        <XAxis dataKey="date" tickFormatter={shortDate} {...axis} minTickGap={24} />
        <YAxis domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} {...axis} />
        <Tooltip {...tooltipStyle} labelFormatter={(d) => formatDate(String(d))} />
        <ReferenceLine y={2} stroke="var(--muted-foreground)" strokeDasharray="4 4" label={{ value: "2/10", fill: "var(--muted-foreground)", fontSize: 10, position: "insideTopRight" }} />
        <Line type="monotone" dataKey="rest" name="At rest" stroke="var(--cyan)" strokeWidth={2} dot={{ r: 2 }} connectNulls />
        <Line type="monotone" dataKey="exercise" name="During exercise" stroke="var(--lime)" strokeWidth={2.2} dot={{ r: 2 }} connectNulls style={glow} />
        <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function SetsChart({ data, currentWeek }: { data: WeeklySets[]; currentWeek: number }) {
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={data} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
        {grid}
        <XAxis dataKey="week" tickFormatter={(w) => `W${w}`} {...axis} />
        <YAxis allowDecimals={false} {...axis} />
        <Tooltip {...tooltipStyle} labelFormatter={(w) => `Week ${w}`} cursor={{ fill: "var(--grid)" }} />
        <Bar dataKey="sets" name="Sets" radius={[4, 4, 1, 1]} maxBarSize={24}>
          {data.map((d) => (
            <Cell key={d.week} fill={d.week === currentWeek ? "var(--lime)" : "color-mix(in srgb, var(--lime) 45%, var(--inset))"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ExerciseChart({ data, repsLabel }: { data: ExercisePoint[]; repsLabel: string }) {
  const hasLoad = data.some((d) => d.load !== null);
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 8, right: hasLoad ? -16 : 8, left: -24, bottom: 0 }}>
        {grid}
        <XAxis dataKey="date" tickFormatter={shortDate} {...axis} minTickGap={24} />
        <YAxis yAxisId="reps" allowDecimals={false} {...axis} />
        {hasLoad && (
          <YAxis
            yAxisId="load"
            orientation="right"
            domain={[0, (max: number) => Math.ceil(max * 1.6)]}
            allowDecimals={false}
            unit=" lb"
            {...axis}
          />
        )}
        <Tooltip {...tooltipStyle} labelFormatter={(d) => formatDate(String(d))} />
        <Line yAxisId="reps" type="monotone" dataKey="reps" name={repsLabel} stroke="var(--cyan)" strokeWidth={2} dot={{ r: 2.5 }} connectNulls />
        {hasLoad && (
          <Line yAxisId="load" type="stepAfter" dataKey="load" name="Load (≈ lb)" stroke="var(--lime)" strokeWidth={2.2} dot={{ r: 2.5 }} connectNulls style={glow} />
        )}
        <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function RomChart({ data, field, goal }: { data: RomPoint[]; field: keyof RomPoint; goal?: number }) {
  const values = data.map((d) => d[field]).filter((v): v is number => typeof v === "number");
  const max = Math.max(goal ?? 0, ...values, 10);
  return (
    <ResponsiveContainer width="100%" height={190}>
      <LineChart data={data} margin={{ top: 12, right: 8, left: -20, bottom: 0 }}>
        {grid}
        <XAxis dataKey="date" tickFormatter={shortDate} {...axis} minTickGap={24} />
        <YAxis domain={[0, Math.ceil(max / 10) * 10 + 10]} unit="°" {...axis} />
        <Tooltip {...tooltipStyle} labelFormatter={(d) => formatDate(String(d))} formatter={(v) => [`${v}°`, "Measured"]} />
        {goal !== undefined && (
          <ReferenceLine y={goal} stroke="var(--pink)" strokeDasharray="4 4" label={{ value: `Goal ${goal}°`, fill: "var(--pink)", fontSize: 10, position: "insideTopRight" }} />
        )}
        <Line type="monotone" dataKey={field} stroke="var(--lime)" strokeWidth={2.2} dot={{ r: 2.5 }} connectNulls style={glow} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function StrengthChart({ data }: { data: StrengthPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={180}>
      <LineChart data={data} margin={{ top: 12, right: 8, left: -20, bottom: 0 }}>
        {grid}
        <XAxis dataKey="date" tickFormatter={shortDate} {...axis} minTickGap={24} />
        <YAxis domain={[0, (max: number) => Math.max(110, Math.ceil(max / 10) * 10)]} unit="%" {...axis} />
        <Tooltip {...tooltipStyle} labelFormatter={(d) => formatDate(String(d))} formatter={(v) => [`${v}%`, "Repaired vs other side"]} />
        <ReferenceLine y={85} stroke="var(--muted-foreground)" strokeDasharray="4 4" label={{ value: "85%", fill: "var(--muted-foreground)", fontSize: 10, position: "insideTopRight" }} />
        <Line type="monotone" dataKey="percent" stroke="var(--lime)" strokeWidth={2.2} dot={{ r: 3 }} style={glow} />
      </LineChart>
    </ResponsiveContainer>
  );
}
