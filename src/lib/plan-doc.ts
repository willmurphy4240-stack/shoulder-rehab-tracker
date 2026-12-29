import { db } from "./db";

/**
 * The person's own written training plan. It lives with their day changes, so
 * it syncs to their account and is never part of the app's public code.
 */
export interface PlanDoc {
  text: string;
}
const KEY = "plan-doc";
export const MAX_PLAN = 100_000;

export async function readPlanDoc(): Promise<PlanDoc | null> {
  return ((await db.days.get(KEY))?.value as PlanDoc | null | undefined) ?? null;
}
export const savePlanDoc = (doc: PlanDoc | null) => db.days.put({ key: KEY, value: doc, at: Date.now() });

/** What's wrong with a chosen file, or null if it can be read as a plan. */
export function planProblem(text: string): string | null {
  if (text.startsWith("%PDF")) return "That's the PDF. Choose the text version of your plan (.txt).";
  if (text.includes("\u0000") || text.includes("\ufffd")) return "This file isn't plain text.";
  if (!text.trim()) return "This file is empty.";
  if (text.length > MAX_PLAN) return "This file is too long.";
  return null;
}

export type Block =
  | { kind: "h1"; text: string }
  | { kind: "h3"; text: string }
  | { kind: "p"; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][] };
export interface PlanSection {
  title: string;
  blocks: Block[];
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

/** Reads headings, lists, tables and paragraphs. Anything else is shown as written. */
export function parsePlan(text: string): PlanSection[] {
  const sections: PlanSection[] = [{ title: "", blocks: [] }];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const { blocks } = sections[sections.length - 1];
    const last = blocks[blocks.length - 1];
    const heading = /^(#{1,3}) (.+)$/.exec(line);
    const item = /^(?:([-*•])|\d+[.)]) (.+)$/.exec(line);
    if (heading?.[1] === "##") sections.push({ title: heading[2], blocks: [] });
    else if (heading) blocks.push({ kind: heading[1] === "#" ? "h1" : "h3", text: heading[2] });
    else if (line.startsWith("|") && /^\|[\s:|-]+\|$/.test(lines[i + 1]?.trim() ?? "")) {
      const rows: string[][] = [];
      let j = i + 2;
      for (; lines[j]?.trim().startsWith("|"); j++) rows.push(cells(lines[j]));
      blocks.push({ kind: "table", head: cells(line), rows });
      i = j - 1;
    } else if (item) {
      const kind = item[1] ? "ul" : "ol";
      if (last?.kind === kind && lines[i - 1]?.trim()) last.items.push(item[2]);
      else blocks.push({ kind, items: [item[2]] });
    } else blocks.push({ kind: "p", text: line });
  }
  return sections.filter((s) => s.title || s.blocks.length);
}
