import { describe, expect, it } from "vitest";
import {
  approvalDeadlineFromRemaining,
  approvalWindowExpired,
  HOST_APPROVAL_WINDOW_MS,
} from "../shared/approvalWindow";

describe("host approval window", () => {
  it("preserves a full 24-hour window without timezone parsing", () => {
    const now = Date.UTC(2026, 11, 3, 11, 30);
    expect(approvalDeadlineFromRemaining(HOST_APPROVAL_WINDOW_MS, now)).toBe(
      now + HOST_APPROVAL_WINDOW_MS
    );
  });

  it("accepts MySQL numeric strings and clamps expired windows", () => {
    expect(approvalDeadlineFromRemaining("3600000", 1000)).toBe(3601000);
    expect(approvalDeadlineFromRemaining(-50, 1000)).toBe(1000);
    expect(approvalWindowExpired("0")).toBe(true);
    expect(approvalWindowExpired("1")).toBe(false);
  });
});
