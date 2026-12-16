import { describe, expect, it } from "vitest";
import { DEFAULT_PHASES, estimatePhase, phaseStatus, phaseWeekRange, type Phase } from "./phases";

const SURGERY = "2026-07-16";

describe("estimatePhase", () => {
  const cases: Array<[number, number]> = [
    [0, 1], [3, 1], [4, 2], [5, 2], [6, 3], [8, 3],
    [9, 4], [11, 4], [12, 5], [16, 5], [17, 6], [40, 6],
  ];
  it.each(cases)("week %i is phase %i", (week, phase) => {
    expect(estimatePhase(DEFAULT_PHASES, week)?.number).toBe(phase);
  });

  it("returns null before surgery", () => {
    expect(estimatePhase(DEFAULT_PHASES, -1)).toBeNull();
  });

  it("works with an edited, unsorted table", () => {
    const custom: Phase[] = [
      { number: 2, name: "B", startWeek: 3 },
      { number: 1, name: "A", startWeek: 0 },
    ];
    expect(estimatePhase(custom, 2)?.name).toBe("A");
    expect(estimatePhase(custom, 3)?.name).toBe("B");
  });
});

describe("phaseWeekRange", () => {
  it("labels ranges and the open-ended last phase", () => {
    expect(phaseWeekRange(DEFAULT_PHASES, DEFAULT_PHASES[0])).toBe("Weeks 0-3");
    expect(phaseWeekRange(DEFAULT_PHASES, DEFAULT_PHASES[3])).toBe("Weeks 9-11");
    expect(phaseWeekRange(DEFAULT_PHASES, DEFAULT_PHASES[5])).toBe("Week 17+");
  });
});

describe("phaseStatus", () => {
  it("estimates from the post-op week when there is no clearance", () => {
    const s = phaseStatus(DEFAULT_PHASES, [], SURGERY, "2026-12-15");
    expect(s.source).toBe("estimate");
    expect(s.shown?.number).toBe(6);
  });

  it("lets a PT clearance override the estimate", () => {
    const s = phaseStatus(DEFAULT_PHASES, [{ phaseNumber: 5, date: "2026-11-20" }], SURGERY, "2026-12-15");
    expect(s.source).toBe("pt");
    expect(s.shown?.number).toBe(5);
    expect(s.estimated?.number).toBe(6);
  });

  it("uses the most recent clearance", () => {
    const s = phaseStatus(
      DEFAULT_PHASES,
      [
        { phaseNumber: 3, date: "2026-09-05" },
        { phaseNumber: 4, date: "2026-10-01" },
      ],
      SURGERY,
      "2026-12-15",
    );
    expect(s.shown?.number).toBe(4);
  });

  it("ignores clearances dated in the future", () => {
    const s = phaseStatus(DEFAULT_PHASES, [{ phaseNumber: 6, date: "2027-01-10" }], SURGERY, "2026-08-25");
    expect(s.source).toBe("estimate");
    expect(s.shown?.number).toBe(2);
  });

  it("falls back to the estimate if the cleared phase was deleted from the table", () => {
    const s = phaseStatus(DEFAULT_PHASES, [{ phaseNumber: 9, date: "2026-10-01" }], SURGERY, "2026-12-15");
    expect(s.source).toBe("estimate");
  });

  it("shows nothing before surgery", () => {
    const s = phaseStatus(DEFAULT_PHASES, [], SURGERY, "2026-07-01");
    expect(s.source).toBe("none");
  });
});
