import { describe, expect, it } from "vitest";
import { parsePlan, planProblem } from "./plan-doc";

describe("a written plan", () => {
  it("reads sections, lists and tables", () => {
    expect(parsePlan("# My plan\nHello\n\n## Week\n### Legs\n1. Squat\n2. Lunge\n\n- Easy\n| Day | Run |\n| --- | --- |\n| Mon | 3 mi |\n| Tue |  |\nDone")).toEqual([
      { title: "", blocks: [{ kind: "h1", text: "My plan" }, { kind: "p", text: "Hello" }] },
      {
        title: "Week",
        blocks: [
          { kind: "h3", text: "Legs" },
          { kind: "ol", items: ["Squat", "Lunge"] },
          { kind: "ul", items: ["Easy"] },
          { kind: "table", head: ["Day", "Run"], rows: [["Mon", "3 mi"], ["Tue", ""]] },
          { kind: "p", text: "Done" },
        ],
      },
    ]);
  });
  it("turns away files it can't show", () => {
    expect(planProblem("%PDF-1.7")).toMatch(/PDF/);
    expect(planProblem("a\u0000b")).toMatch(/plain text/);
    expect(planProblem("  ")).toMatch(/empty/);
    expect(planProblem("x".repeat(100_001))).toMatch(/too long/);
    expect(planProblem("# Plan")).toBeNull();
  });
});
