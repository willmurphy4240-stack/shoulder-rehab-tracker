"use client";

import React, { useId } from "react";
import { ChevronDown } from "lucide-react";

export type FitnessBentoTheme = "dark" | "light";

export interface TrainerItem {
  /** Unique identifier for the trainer */
  id: string;
  /** Accessible name for alt text */
  name: string;
  /** Portrait image URL or data URI */
  avatarUrl: string;
}

export interface MonthlyStatItem {
  /** Short month label (e.g. "JAN") */
  month: string;
  /** Bar height / metric value */
  value: number;
  /** Highlights the active bar with the bright neon lime gradient */
  highlighted?: boolean;
}

export interface FitnessBentoGridProps {
  /** Color theme: "dark" (default, matches original) or "light" (day theme) */
  theme?: FitnessBentoTheme;
  /** Hero metric value displayed in the top-right chart card */
  metricHeadline?: string;
  /** Label for the top-right activity filter button */
  activityFilterLabel?: string;
  /** Label for the top-right users pill */
  usersBadgeLabel?: string;
  /** Label for the leaderboard stats timeframe button */
  statsFilterLabel?: string;
  /** Monthly bar chart items */
  monthlyStats?: MonthlyStatItem[];
  /** Trainer portraits displayed in the bottom-right card */
  trainers?: TrainerItem[];
  /** Optional click handler for the Activity filter button */
  onActivityFilterClick?: () => void;
  /** Optional click handler for the Stats timeframe filter button */
  onStatsFilterClick?: () => void;
  /** Optional additional classes for the outer wrapper */
  className?: string;
}

const DEFAULT_MONTHLY_STATS: MonthlyStatItem[] = [
  { month: "JAN", value: 77 },
  { month: "FEB", value: 115, highlighted: true },
  { month: "MAR", value: 77 },
  { month: "APR", value: 65 },
  { month: "MAY", value: 17 },
  { month: "JUN", value: 90 },
  { month: "JUL", value: 65 },
];

// The original component embedded base64 trainer portraits. Per the
// integration notes, these are filled with Unsplash stock portraits instead.
const DEFAULT_TRAINERS: TrainerItem[] = [
  { id: "trainer-1", name: "Trainer 1", avatarUrl: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop" },
  { id: "trainer-2", name: "Trainer 2", avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop" },
  { id: "trainer-3", name: "Trainer 3", avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop" },
  { id: "trainer-4", name: "Trainer 4", avatarUrl: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop" },
  { id: "trainer-5", name: "Trainer 5", avatarUrl: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop" },
];

const Y_AXIS_TICKS = [
  { label: "8K", top: 20 },
  { label: "6K", top: 53 },
  { label: "4K", top: 86 },
  { label: "2K", top: 119 },
  { label: "0", top: 152 },
] as const;

export const SparkleIcon: React.FC<{ className?: string; color?: string }> = ({
  className,
  color = "#9AF500",
}) => (
  <svg
    viewBox="0 0 26 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M13 0C13.3 11.6 16.6 15.65 26 16C16.6 16.35 13.3 20.4 13 32C12.7 20.4 9.4 16.35 0 16C9.4 15.65 12.7 11.6 13 0Z"
      fill={color}
    />
  </svg>
);

export const ActivityRingsIcon: React.FC<{ isLight: boolean }> = ({ isLight }) => (
  <svg
    viewBox="0 0 60 60"
    className="w-[54px] h-[54px]"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label="Concentric move, exercise, and stand activity rings"
  >
    {/* Outer Pink Ring */}
    <circle
      cx="30"
      cy="30"
      r="23"
      stroke={isLight ? "#FCE7F3" : "#2B1119"}
      strokeWidth="6.5"
    />
    <path
      d="M 30 7 A 23 23 0 1 1 25.5 7.45"
      stroke="#F62064"
      strokeWidth="6.5"
      strokeLinecap="round"
    />
    {/* Middle Lime Ring */}
    <circle
      cx="30"
      cy="30"
      r="16"
      stroke={isLight ? "#ECFCCB" : "#1E260F"}
      strokeWidth="6.5"
    />
    <path
      d="M 30 14 A 16 16 0 1 1 22.8 15.7"
      stroke={isLight ? "#84CC16" : "#B6FA04"}
      strokeWidth="6.5"
      strokeLinecap="round"
    />
    {/* Inner Cyan Ring */}
    <circle
      cx="30"
      cy="30"
      r="9.2"
      stroke={isLight ? "#CFFAFE" : "#0C2624"}
      strokeWidth="6"
    />
    <path
      d="M 30 20.8 A 9.2 9.2 0 1 1 25.2 22.1"
      stroke={isLight ? "#06B6D4" : "#06FAE4"}
      strokeWidth="6"
      strokeLinecap="round"
    />
  </svg>
);

interface WorkoutBadge {
  id: string;
  label: string;
  offsetX: number;
  offsetY: number;
  icon: React.ReactNode;
}

const WORKOUT_BADGES: WorkoutBadge[] = [
  {
    id: "high-knees",
    label: "High Intensity",
    offsetX: 0,
    offsetY: -43,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[16px] h-[16px]" fill="#111111">
        <circle cx="12" cy="4.5" r="2.1" />
        <path d="M10.5 7.5L13 8l2.5-2.5 1.4 1.3-3.2 3.3-.6 3 3 2.5-.8 4.2-1.9-.3.5-3-2.5-2-2 2.5-.5 3.8-1.9-.2.6-4.5 2.4-2.8.4-3.7-2.2 1.2-.8-1.5 3.4-1.8z" />
      </svg>
    ),
  },
  {
    id: "walk",
    label: "Walking",
    offsetX: -67,
    offsetY: -34.5,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[16px] h-[16px]" fill="#111111">
        <circle cx="13" cy="4.5" r="2.1" />
        <path d="M12.5 7.5l-2 1.2-2.2 3.2 1.5 1 1.6-2.2.8 2.8-2.5 6.8 1.9.6 2-5 1.8 2.2v3.3h1.9v-4l-2-2.8.6-2.6 2.4 1.6.9-1.5-2.8-2-1.6-2.6z" />
      </svg>
    ),
  },
  {
    id: "run",
    label: "Running",
    offsetX: 65.5,
    offsetY: -34.5,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[16px] h-[16px]" fill="#111111">
        <circle cx="13.5" cy="4.5" r="2.1" />
        <path d="M10 8l3-.5 2.5 2.5 2.5-.8.5 1.7-3.4 1.1-1.5-1.4-.9 2.5 2.8 2.4-1.2 4.6-1.9-.5.9-3.4-2.4-2-2.5 2.2-3.2-.5.3-1.9 2.5.4 2.2-2.2.7-2.5-2.2 1-.7-1.5 3.1-1.6z" />
      </svg>
    ),
  },
  {
    id: "core-row",
    label: "Rowing",
    offsetX: -87,
    offsetY: 0,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[16px] h-[16px]" fill="#111111">
        <circle cx="9.5" cy="7" r="1.9" />
        <path d="M9.5 9.5l3 2.5h4.5v1.7h-5.2l-1.8-1.4v3.3h5.8l2 2.2-1.3 1.2-1.6-1.6H8.2v-5.8L9.5 9.5z" />
        <rect x="6" y="18" width="12" height="1.7" rx="0.85" />
      </svg>
    ),
  },
  {
    id: "dance",
    label: "Dance",
    offsetX: -48,
    offsetY: 0,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[16px] h-[16px]" fill="#111111">
        <circle cx="12" cy="5.5" r="1.9" />
        <path d="M11 8L8.5 3.5 7 4.3 9.8 9.2l.4 4.2-2.7 6.3 1.8.7 2.2-5 2.4 5 1.8-.7-2.6-6.2.3-3.2 2.8 2.2 1-1.4L13.5 8H11z" />
      </svg>
    ),
  },
  {
    id: "cycling",
    label: "Cycling",
    offsetX: 46,
    offsetY: 0,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[16px] h-[16px]" fill="#111111">
        <circle cx="13" cy="5" r="1.9" />
        <path d="M12.2 7.5l-3 2.6 2.4 2.8-1.8 4h2l1.4-3.3 2.3-1.4-1.2-2.2 2.8.8.4-1.6-3.8-1.2-1.5-.5z" />
        <path
          d="M7 18.5h10M9 18.5l2-3.5m4 3.5l-1.5-3.5"
          stroke="#111111"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: "yoga",
    label: "Yoga",
    offsetX: 85,
    offsetY: 0,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[16px] h-[16px]" fill="#111111">
        <circle cx="11.5" cy="5.5" r="1.9" />
        <path d="M11 8l-3.5-1.5-.6 1.5 3.3 1.4v4.2l-1.5 6.4h1.9l1.2-5.4 5.5-2.1-.6-1.6-4.2 1.6V9.2l4.5-.8-.3-1.6L11 8z" />
      </svg>
    ),
  },
  {
    id: "plank",
    label: "Core",
    offsetX: -67,
    offsetY: 36,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[16px] h-[16px]" fill="#111111">
        <circle cx="16.5" cy="9.5" r="1.8" />
        <path d="M5 14.5l9.5-2.5 2.5 2.5h-1.8l-1.3-1.2-4.8 1.4 1.5 2.8H8.8l-1.3-2.3-2 .6-.5-1.3z" />
      </svg>
    ),
  },
  {
    id: "lunge",
    label: "Strength",
    offsetX: 0,
    offsetY: 42.5,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[16px] h-[16px]" fill="#111111">
        <circle cx="12" cy="4.8" r="2" />
        <path d="M11.2 7.5l-2.5 2.2 1 1.3 1.6-1.3v3.8l-3.2 2.4v4.1h1.9v-3.2l2.1-1.5 2.2 1.8-.4 2.9h1.9l.6-3.7-3-2.5V9.5l2.2 1.5.9-1.4-2.8-2.1h-2.5z" />
      </svg>
    ),
  },
  {
    id: "stretch",
    label: "Cooldown",
    offsetX: 65.5,
    offsetY: 36,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[16px] h-[16px]" fill="#111111">
        <circle cx="10.5" cy="5.5" r="1.9" />
        <path d="M11 8c2.2 0 3.8 1.6 4.2 4l-1.6.4c-.3-1.5-1.1-2.5-2.4-2.6l-.8 3.6 2.8 6.4h-1.9l-2.2-5-2.2 5H5l2.7-6.5L8.7 9c.5-.6 1.3-1 2.3-1z" />
      </svg>
    ),
  },
];

export const FitnessBentoGrid: React.FC<FitnessBentoGridProps> = ({
  theme = "dark",
  metricHeadline = "67K",
  activityFilterLabel = "ACTIVITY",
  usersBadgeLabel = "USERS",
  statsFilterLabel = "LAST 28 DAYS",
  monthlyStats = DEFAULT_MONTHLY_STATS,
  trainers = DEFAULT_TRAINERS,
  onActivityFilterClick,
  onStatsFilterClick,
  className = "",
}) => {
  const isLight = theme === "light";
  const rawId = useId();
  const glowFilterId = `neon-line-glow-${rawId.replace(/:/g, "")}`;

  const maxStatValue =
    monthlyStats.length > 0
      ? Math.max(...monthlyStats.map((item) => item.value), 1)
      : 115;

  const cardSurface = isLight
    ? "bg-white border border-[#E5E7EB] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_16px_rgba(15,23,42,0.03)]"
    : "bg-[#121212]";

  const headingColor = isLight ? "text-[#0A0A0A]" : "text-[#F5F5F5]";
  const subtitleColor = isLight ? "text-[#6B7280]" : "text-[#8E8E93]";
  const pillSurface = isLight
    ? "bg-white border border-[#E5E7EB] text-[#374151] shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-[#D1D5DB]"
    : "bg-[#161616] border border-white/[0.06] text-[#D4D4D4] hover:border-white/[0.14]";

  return (
    <div
      className={[
        "min-h-screen w-full flex items-center justify-center p-4 sm:p-[18px] transition-colors duration-200",
        "font-['Satoshi',-apple-system,BlinkMacSystemFont,'Inter',sans-serif] antialiased",
        "[font-feature-settings:'ss01','cv02'] selection:bg-[#9AF500] selection:text-black",
        isLight ? "bg-[#F5F6F7]" : "bg-[#020202]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="w-full max-w-[730px] flex flex-col gap-[12px]">
        {/* Top Hero Bento Card */}
        <section
          aria-label="Fitness goals and live metrics"
          className={`relative w-full min-h-[276px] rounded-[16px] overflow-hidden flex flex-col md:flex-row items-center justify-between ${cardSurface}`}
        >
          {/* Left Copy Column */}
          <div className="w-full md:w-[430px] px-7 py-8 md:py-0 md:pl-[52px] md:pr-[20px] flex flex-col items-center justify-center text-center z-10">
            <h2
              className={`text-[25px] font-bold leading-[1.16] tracking-[-0.025em] ${headingColor}`}
            >
              Track fitness goals
              <br />
              with on screen metrics
              <br />
              &amp; move ring
            </h2>
            <p
              className={`mt-[13px] max-w-[325px] text-[12.5px] font-normal leading-[1.48] tracking-[-0.005em] ${subtitleColor}`}
            >
              Sync your watch data with workout videos for on-screen metrics,
              including heart rate visualization.
            </p>
          </div>

          {/* Right Embedded Metrics Chart Card */}
          <div
            className="relative w-full md:w-[300px] h-[244px] md:mt-[32px] self-end rounded-tl-[16px] overflow-hidden shrink-0"
            style={{
              background: isLight
                ? "linear-gradient(180deg, #F8FAFC 0%, #F3F4F6 62%, #FFFFFF 96%)"
                : "linear-gradient(180deg, #212121 0%, #181818 62%, #121212 96%)",
            }}
          >
            {/* Fading top-left inner border */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 rounded-tl-[16px] border-t border-l ${
                isLight ? "border-[#E5E7EB]" : "border-white/[0.07]"
              }`}
              style={{
                maskImage:
                  "linear-gradient(160deg, black 35%, transparent 88%)",
                WebkitMaskImage:
                  "linear-gradient(160deg, black 35%, transparent 88%)",
              }}
            />

            {/* Card Header */}
            <div className="flex items-center justify-between pl-[24px] pr-0 pt-[22px]">
              <span
                className={`text-[28px] font-bold leading-none tracking-[-0.03em] tabular-nums ${
                  isLight ? "text-[#0A0A0A]" : "text-white"
                }`}
              >
                {metricHeadline}
              </span>
              <div className="flex items-center gap-[8px] -mr-[10px]">
                <button
                  type="button"
                  onClick={onActivityFilterClick}
                  aria-label="Filter activity metrics"
                  className={`inline-flex items-center gap-[4px] rounded-full px-[12px] py-[6px] text-[8.5px] font-bold tracking-[0.08em] uppercase cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#84CC16]/60 ${pillSurface}`}
                >
                  <span>{activityFilterLabel}</span>
                  <ChevronDown
                    className={`w-[10px] h-[10px] ${
                      isLight ? "text-[#6B7280]" : "text-[#A3A3A3]"
                    }`}
                    aria-hidden="true"
                  />
                </button>
                <span
                  className={`inline-flex items-center rounded-full px-[12px] py-[6px] text-[8.5px] font-bold tracking-[0.08em] uppercase ${pillSurface}`}
                >
                  {usersBadgeLabel}
                </span>
              </div>
            </div>

            {/* Y-Axis & Smooth Neon Line Chart */}
            <div className="relative w-full h-[175px] mt-[8px]">
              {/* Gridlines and Y-Axis Labels */}
              {Y_AXIS_TICKS.map((tick) => (
                <div
                  key={tick.label}
                  className="absolute left-[22px] right-0 flex items-center"
                  style={{ top: `${tick.top}px` }}
                >
                  <span
                    className={`w-[18px] text-[8px] font-medium tabular-nums leading-none ${
                      isLight ? "text-[#9CA3AF]" : "text-[#5A5A5C]"
                    }`}
                  >
                    {tick.label}
                  </span>
                  <div
                    className={`flex-1 h-px ${
                      isLight ? "bg-slate-900/[0.06]" : "bg-white/[0.05]"
                    }`}
                  />
                </div>
              ))}

              {/* SVG Curve */}
              <svg
                viewBox="0 0 300 175"
                className="absolute inset-0 w-full h-full overflow-visible"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                role="img"
                aria-label="Activity trend line chart peaking near 7K"
              >
                <defs>
                  <filter
                    id={glowFilterId}
                    x="-20%"
                    y="-20%"
                    width="140%"
                    height="140%"
                  >
                    <feGaussianBlur
                      stdDeviation={isLight ? "1.4" : "2.5"}
                      result="blur"
                    />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <path
                  d="M 45 78 C 54 96, 62 112, 72 107 C 81 102, 86 64, 95 62 C 103 61, 108 94, 117 98 C 123 101, 128 92, 134 99 C 139 105, 142 120, 146 120 C 153 120, 159 77, 166 77 C 174 77, 186 144, 195 144 C 204 144, 214 106, 228 103 C 236 101, 243 100, 250 82 C 256 66, 260 45, 266 45 C 272 45, 277 63, 284 63 C 290 63, 296 48, 300 37"
                  stroke={isLight ? "#65A30D" : "#9EF600"}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter={`url(#${glowFilterId})`}
                />
                {/* Highlighted Data Point */}
                <circle
                  cx="266"
                  cy="45"
                  r="8"
                  fill={isLight ? "#84CC16" : "#9EF600"}
                  fillOpacity={isLight ? "0.24" : "0.22"}
                />
                <circle
                  cx="266"
                  cy="45"
                  r="3.4"
                  fill={isLight ? "#65A30D" : "#B5FF1A"}
                />
              </svg>
            </div>
          </div>
        </section>

        {/* Bottom Two-Column Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-[365px_353px] gap-[12px]">
          {/* Bottom-Left Card: Activity Leaderboards */}
          <section
            aria-label="Activity Leaderboards"
            className={`w-full h-[406px] rounded-[16px] px-[33px] pt-[36px] pb-[36px] flex flex-col items-center ${cardSurface}`}
          >
            <h2
              className={`text-[24px] font-bold leading-[1.2] tracking-[-0.025em] text-center ${headingColor}`}
            >
              Activity Leaderboards
            </h2>
            <p
              className={`mt-[8px] text-[12.5px] font-normal leading-[1.45] tracking-[-0.005em] text-center ${subtitleColor}`}
            >
              Constant competition for the motivation you need.
            </p>

            {/* Inner Stats Card */}
            <div
              className={`mt-[24px] w-full max-w-[298px] h-[244px] rounded-[16px] border px-[24px] pt-[22px] pb-[20px] flex flex-col justify-between ${
                isLight ? "border-[#E5E7EB]" : "border-white/[0.05]"
              }`}
              style={{
                background: isLight
                  ? "linear-gradient(180deg, #F9FAFB 0%, #F3F4F6 100%)"
                  : "linear-gradient(180deg, #232323 0%, #1B1B1B 100%)",
              }}
            >
              {/* Stats Header */}
              <div className="flex items-center justify-between">
                <span
                  className={`text-[19px] font-medium leading-none tracking-[-0.01em] ${
                    isLight ? "text-[#111827]" : "text-white"
                  }`}
                >
                  Stats
                </span>
                <button
                  type="button"
                  onClick={onStatsFilterClick}
                  aria-label="Select leaderboard stats timeframe"
                  className={`inline-flex items-center gap-[5px] rounded-full px-[12px] py-[6px] text-[8.5px] font-bold tracking-[0.08em] uppercase cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#84CC16]/60 ${pillSurface}`}
                >
                  <span>{statsFilterLabel}</span>
                  <ChevronDown
                    className={`w-[10px] h-[10px] ${
                      isLight ? "text-[#6B7280]" : "text-[#A3A3A3]"
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              {/* Monthly Bar Chart */}
              <div
                role="list"
                aria-label="Monthly activity stats"
                className="flex items-end justify-between gap-[12px] pt-[12px]"
              >
                {monthlyStats.map((item) => {
                  const barHeight = Math.max(
                    8,
                    Math.round((item.value / maxStatValue) * 115)
                  );
                  const barGradient = isLight
                    ? item.highlighted
                      ? "linear-gradient(180deg, #84CC16 0%, #65A30D 100%)"
                      : "linear-gradient(180deg, #D9F99D 0%, #A3E635 100%)"
                    : item.highlighted
                      ? "linear-gradient(180deg, #A4FB04 0%, #82D900 100%)"
                      : "linear-gradient(180deg, #4B6E09 0%, #7AC900 100%)";

                  return (
                    <div
                      key={item.month}
                      role="listitem"
                      aria-label={`${item.month}: ${item.value}`}
                      className="flex flex-col items-center flex-1"
                    >
                      <div
                        className="w-[23px] rounded-t-[4px] rounded-b-[1px]"
                        style={{
                          height: `${barHeight}px`,
                          background: barGradient,
                        }}
                      />
                      <span
                        className={`mt-[10px] text-[8px] font-medium tracking-[0.06em] uppercase ${
                          isLight ? "text-[#6B7280]" : "text-[#5E5E60]"
                        }`}
                      >
                        {item.month}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Bottom-Right Column: 3 Stacked Cards */}
          <div className="flex flex-col gap-[12px]">
            {/* Card 1: Multisport workouts */}
            <section
              aria-label="Multisport workouts"
              className={`w-full h-[200px] rounded-[16px] flex flex-col items-center pt-[26px] relative overflow-hidden ${cardSurface}`}
            >
              <h2
                className={`text-[22px] font-bold leading-[1.2] tracking-[-0.025em] text-center ${headingColor}`}
              >
                Multisport workouts
              </h2>

              {/* Concentric Rings + Surrounding Sport Badges */}
              <div className="relative w-full flex-1 flex items-center justify-center">
                <div className="relative w-[220px] h-[120px] flex items-center justify-center">
                  <ActivityRingsIcon isLight={isLight} />

                  {WORKOUT_BADGES.map((badge) => (
                    <div
                      key={badge.id}
                      title={badge.label}
                      role="img"
                      aria-label={badge.label}
                      className={`absolute w-[27px] h-[27px] rounded-full flex items-center justify-center ${
                        isLight
                          ? "bg-[#A3FA04] ring-1 ring-[#65A30D]/20 shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                          : "bg-[#A3FA04]"
                      }`}
                      style={{
                        left: `calc(50% + ${badge.offsetX}px - 13.5px)`,
                        top: `calc(50% + ${badge.offsetY}px - 13.5px)`,
                      }}
                    >
                      {badge.icon}
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Card 2: Always something new */}
            <section
              aria-label="Always something new"
              className={`relative w-full h-[91px] rounded-[16px] flex items-center justify-center px-6 ${cardSurface}`}
            >
              <SparkleIcon
                color={isLight ? "#65A30D" : "#9AF500"}
                className="absolute top-[13px] left-[22px] w-[22px] h-[28px]"
              />
              <h2
                className={`text-[22px] font-bold leading-[1.2] tracking-[-0.025em] text-center ${headingColor}`}
              >
                Always something new
              </h2>
              <SparkleIcon
                color={isLight ? "#65A30D" : "#9AF500"}
                className="absolute bottom-[9px] right-[22px] w-[23px] h-[29px]"
              />
            </section>

            {/* Card 3: World's top trainers */}
            <section
              aria-label="World's top trainers"
              className={`w-full h-[91px] rounded-[16px] px-[22px] flex items-center justify-between ${cardSurface}`}
            >
              <h2
                className={`text-[15px] font-bold leading-[1.2] tracking-[-0.01em] text-center pl-[6px] ${headingColor}`}
              >
                World&rsquo;s top
                <br />
                trainers
              </h2>

              <div
                role="list"
                aria-label="Featured trainers"
                className="flex items-center"
              >
                {trainers.map((trainer, index) => (
                  <div
                    key={trainer.id}
                    role="listitem"
                    className={`w-[50px] h-[50px] rounded-full border-[2.5px] overflow-hidden shrink-0 ${
                      isLight
                        ? "border-[#74C900] bg-[#F3F4F6] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                        : "border-[#9AF500] bg-[#E5E5E5]"
                    } ${index > 0 ? "-ml-[10px]" : ""}`}
                  >
                    <img
                      src={trainer.avatarUrl}
                      alt={trainer.name}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover grayscale"
                    />
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FitnessBentoGrid;
