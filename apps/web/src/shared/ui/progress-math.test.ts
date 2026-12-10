import { describe, expect, it } from "vitest";
import { getProgressMetrics } from "./progress-math";

describe("getProgressMetrics", () => {
  it("returns the normalized value and ratio", () => {
    expect(getProgressMetrics(25, 50)).toEqual({ max: 50, value: 25, ratio: 0.5 });
  });

  it("clamps values below zero and above the maximum", () => {
    expect(getProgressMetrics(-4)).toEqual({ max: 100, value: 0, ratio: 0 });
    expect(getProgressMetrics(140)).toEqual({ max: 100, value: 100, ratio: 1 });
  });

  it("uses safe defaults for invalid values", () => {
    expect(getProgressMetrics(Number.NaN, 0)).toEqual({ max: 100, value: 0, ratio: 0 });
    expect(getProgressMetrics(30, Number.POSITIVE_INFINITY)).toEqual({
      max: 100,
      value: 30,
      ratio: 0.3,
    });
  });
});
