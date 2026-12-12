import { describe, expect, it } from "vitest";
import {
  hasManualBookingDraftContent,
  parseManualBookingDraft,
  type ManualBookingDraft,
} from "../client/src/components/manualBookingDraft";

const emptyDraft = (): ManualBookingDraft => ({
  client: { name: "", email: "", phone: "" },
  cc: "",
  reference: "",
  notes: "",
  items: [{ description: "", startAt: "", endAt: "", quantity: "1", unitPrice: "", notes: "" }],
});

describe("manual booking draft", () => {
  it("recognises unfinished client, notes and service data", () => {
    expect(hasManualBookingDraftContent(emptyDraft())).toBe(false);
    expect(hasManualBookingDraftContent({ ...emptyDraft(), notes: "Call on arrival" })).toBe(true);
    const withItem = emptyDraft();
    withItem.items[0].description = "Airport pickup";
    expect(hasManualBookingDraftContent(withItem)).toBe(true);
  });

  it("restores a complete saved draft and rejects corrupt data", () => {
    const draft = emptyDraft();
    draft.client.name = "Jane";
    draft.items[0].unitPrice = "12000";
    expect(parseManualBookingDraft(JSON.stringify(draft))).toEqual(draft);
    expect(parseManualBookingDraft('{"client":{}}')).toBeNull();
  });
});
