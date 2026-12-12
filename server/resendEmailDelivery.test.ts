import { describe, expect, it } from "vitest";
import { supportedEmailDeliverySubject } from "./lib/resendEmailDelivery";

describe("infrastructure email resend", () => {
  it("only accepts email subjects that can be reconstructed from authoritative data", () => {
    expect(supportedEmailDeliverySubject("[Affix] Service booking #42"))
      .toEqual({ type: "manual_booking", id: 42 });
    expect(supportedEmailDeliverySubject("[Affix] Reminder: complete setup for offline booking #16"))
      .toEqual({ type: "onboarding_reminder", id: 16 });
    expect(supportedEmailDeliverySubject("Reset your password")).toBeNull();
    expect(supportedEmailDeliverySubject("[Affix] Service booking #42 extra")).toBeNull();
  });
});
