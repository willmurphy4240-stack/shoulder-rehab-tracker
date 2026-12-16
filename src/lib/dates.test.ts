import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  isValidISODate,
  monthsPostOp,
  postOpDay,
  todayInAppZone,
  weekAndDay,
} from "./dates";

const SURGERY = "2026-07-16";

describe("postOpDay", () => {
  it("treats the surgery date as day 0", () => {
    expect(postOpDay(SURGERY, SURGERY)).toBe(0);
    expect(postOpDay(SURGERY, "2026-07-17")).toBe(1);
  });

  it("counts real calendar days across months", () => {
    expect(postOpDay(SURGERY, "2026-08-16")).toBe(31);
    expect(postOpDay(SURGERY, "2026-12-15")).toBe(152);
  });

  it("is negative before surgery", () => {
    expect(postOpDay(SURGERY, "2026-07-13")).toBe(-3);
  });

  it("is not shifted by the fall DST change (Nov 1, 2026)", () => {
    expect(daysBetween("2026-10-31", "2026-11-01")).toBe(1);
    expect(daysBetween("2026-10-31", "2026-11-02")).toBe(2);
  });

  it("is not shifted by the spring DST change (Mar 8, 2026)", () => {
    expect(daysBetween("2026-03-07", "2026-03-08")).toBe(1);
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
  });

  it("handles leap years", () => {
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(daysBetween("2027-02-28", "2027-03-01")).toBe(1);
  });
});

describe("weekAndDay", () => {
  it("starts at week 0, day 0", () => {
    expect(weekAndDay(0)).toEqual({ week: 0, day: 0 });
    expect(weekAndDay(6)).toEqual({ week: 0, day: 6 });
    expect(weekAndDay(7)).toEqual({ week: 1, day: 0 });
    expect(weekAndDay(10)).toEqual({ week: 1, day: 3 });
    expect(weekAndDay(152)).toEqual({ week: 21, day: 5 });
  });

  it("returns null before surgery", () => {
    expect(weekAndDay(-1)).toBeNull();
  });
});

describe("todayInAppZone (America/Chicago)", () => {
  it("uses Chicago's date late in the evening, when UTC is already tomorrow", () => {
    // 11:30 PM CST on Dec 15 = 05:30 UTC on Dec 16
    expect(todayInAppZone(new Date("2026-12-16T05:30:00Z"))).toBe("2026-12-15");
  });

  it("rolls over exactly at Chicago midnight", () => {
    expect(todayInAppZone(new Date("2026-12-16T05:59:59Z"))).toBe("2026-12-15");
    expect(todayInAppZone(new Date("2026-12-16T06:00:00Z"))).toBe("2026-12-16");
  });

  it("uses the CDT offset in summer", () => {
    // Chicago is UTC-5 in July
    expect(todayInAppZone(new Date("2026-07-10T04:59:00Z"))).toBe("2026-07-09");
    expect(todayInAppZone(new Date("2026-07-10T05:00:00Z"))).toBe("2026-07-10");
  });

  it("handles the hours around the DST changes", () => {
    // Nov 1, 2026: 2:00 AM CDT falls back to 1:00 AM CST
    expect(todayInAppZone(new Date("2026-11-01T06:30:00Z"))).toBe("2026-11-01");
    expect(todayInAppZone(new Date("2026-11-02T05:59:00Z"))).toBe("2026-11-01");
    // Mar 8, 2026: 2:00 AM CST jumps to 3:00 AM CDT
    expect(todayInAppZone(new Date("2026-03-08T08:30:00Z"))).toBe("2026-03-08");
    expect(todayInAppZone(new Date("2026-03-09T04:59:00Z"))).toBe("2026-03-08");
  });

  it("gives day counts that agree with the calendar on either side of midnight", () => {
    const before = todayInAppZone(new Date("2026-11-02T05:59:00Z"));
    const after = todayInAppZone(new Date("2026-11-02T06:01:00Z"));
    expect(postOpDay(SURGERY, after) - postOpDay(SURGERY, before)).toBe(1);
  });
});

describe("helpers", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("validates dates", () => {
    expect(isValidISODate("2026-07-10")).toBe(true);
    expect(isValidISODate("2026-02-30")).toBe(false);
    expect(isValidISODate("7/10/2026")).toBe(false);
  });

  it("counts whole months", () => {
    expect(monthsPostOp(SURGERY, "2026-08-15")).toBe(0);
    expect(monthsPostOp(SURGERY, "2026-08-16")).toBe(1);
    expect(monthsPostOp(SURGERY, "2026-12-15")).toBe(4);
  });
});
