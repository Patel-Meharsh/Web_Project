import { describe, expect, it } from "vitest";
import {
  localDateString,
  nextRecurringAt,
  recurringIdempotencyKey,
  recurringLabel,
  zonedDateTime,
} from "./recurring";

describe("recurring schedule calculation", () => {
  const zone = "Asia/Kolkata";

  it("runs daily at 06:00 in the user's timezone", () => {
    const beforeSix = new Date("2026-12-11T00:00:00.000Z");
    expect(nextRecurringAt({ frequency: "daily" }, beforeSix, zone).toISOString()).toBe(
      "2026-12-11T00:30:00.000Z",
    );
    const afterSix = new Date("2026-12-11T02:00:00.000Z");
    expect(nextRecurringAt({ frequency: "daily" }, afterSix, zone).toISOString()).toBe(
      "2026-12-12T00:30:00.000Z",
    );
  });

  it("selects the next weekday, not the current one after its scheduled time", () => {
    const afterMonday = new Date("2026-12-07T02:00:00.000Z");
    expect(
      nextRecurringAt({ frequency: "weekly", weekday: 1 }, afterMonday, zone).toISOString(),
    ).toBe("2026-12-14T00:30:00.000Z");
  });

  it("supports a monthly last-day schedule", () => {
    const afterDecember = new Date("2026-12-30T02:00:00.000Z");
    expect(
      nextRecurringAt({ frequency: "monthly", lastDay: true }, afterDecember, zone).toISOString(),
    ).toBe("2026-12-31T00:30:00.000Z");
  });

  it("clamps a yearly leap-day schedule to the last valid day in a non-leap year", () => {
    const after2027 = new Date("2027-01-01T00:00:00.000Z");
    expect(
      nextRecurringAt(
        { frequency: "yearly", month: 2, dayOfMonth: 29 },
        after2027,
        zone,
      ).toISOString(),
    ).toBe("2027-02-28T00:30:00.000Z");
  });

  it("converts a future start date at 06:00 local time", () => {
    expect(zonedDateTime("2026-12-12", 6, zone).toISOString()).toBe("2026-12-12T00:30:00.000Z");
    expect(localDateString(new Date("2026-12-11T20:00:00.000Z"), zone)).toBe("2026-12-12");
  });

  it("uses stable idempotency keys and readable labels", () => {
    const occurrence = new Date("2026-12-12T00:30:00.000Z");
    expect(recurringIdempotencyKey("rule-1", occurrence)).toBe(
      recurringIdempotencyKey("rule-1", occurrence),
    );
    expect(recurringLabel({ frequency: "weekly", weekday: 1 })).toBe("Repeats every Monday");
    expect(recurringLabel({ frequency: "monthly", lastDay: true })).toBe(
      "Repeats on the last day of each month",
    );
  });
});
