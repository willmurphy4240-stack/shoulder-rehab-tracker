import { describe, expect, it } from "vitest";
import { formatPace, trainingWeek } from "./training";

it("calculates average pace and handles incomplete data", () => {
  expect(formatPace(3, 1455)).toBe("8:05 /mi");
  expect(formatPace(2, 1199)).toBe("10:00 /mi");
  expect(formatPace(0, 120)).toBeUndefined();
  expect(formatPace(3)).toBeUndefined();
});

describe("trainingWeek", () => {
  it("places the repeating split in Monday–Sunday order", () => {
    const week = trainingWeek("2026-12-27");
    expect(week.map((day) => day.plan?.id ?? "rest")).toEqual(["lower", "speed", "upper", "medium", "back", "long", "rest"]);
    expect(week[0]).toMatchObject({ date: "2026-12-21", weekday: "Monday" });
    expect(week[6]).toMatchObject({ date: "2026-12-27", weekday: "Sunday" });
  });

  it("spans the year boundary without shifting the weekday", () => {
    const week = trainingWeek("2027-01-01");
    expect(week.find((day) => day.date === "2027-01-01")?.plan?.id).toBe("back");
    expect(week[0].date).toBe("2026-12-28");
    expect(week[6].date).toBe("2027-01-03");
  });
});
