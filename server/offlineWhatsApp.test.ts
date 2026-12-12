import { describe, expect, it } from "vitest";
import { normalizePhoneE164, whatsappRecipient } from "./lib/phone";
import {
  bookingWhatsAppContent,
  reminderWhatsAppContent,
  manualBookingWhatsAppContent,
} from "./lib/offlineWhatsApp";

describe("offline WhatsApp phone normalization", () => {
  it.each([
    ["+254 712 345 678", "+254712345678"],
    ["00254 712 345 678", "+254712345678"],
    ["254 712 345 678", "+254712345678"],
    ["+256 772 123 456", "+256772123456"],
    ["256772123456", "+256772123456"],
    ["+1 (415) 555-2671", "+14155552671"],
    ["14155552671", "+14155552671"],
    ["44 20 7946 0958", "+442079460958"],
    ["971 50 123 4567", "+971501234567"],
  ])("normalizes %s", (input, expected) => {
    expect(normalizePhoneE164(input)).toBe(expected);
  });

  it("returns Meta's digits-only recipient form", () => {
    expect(whatsappRecipient("+254 112 345 678")).toBe("254112345678");
    expect(whatsappRecipient("256772123456")).toBe("256772123456");
  });

  it.each(["", "123", "0712 345 678", "0712abc"])(
    "rejects invalid value %s",
    input => {
      expect(() => normalizePhoneE164(input)).toThrow();
    }
  );
});

describe("offline WhatsApp actions", () => {
  it("tells the client that a manual invoice was updated", () => {
    const message = manualBookingWhatsAppContent({
      name: "Client", manualBookingId: 9, itemCount: 2,
      totalAmount: 12000, amountPaid: 2000,
      invoiceUrl: "https://affixworld.com/invoice/example", updated: true,
    });
    expect(message.summary).toContain("updated service booking #9");
    expect(message.summary).toContain("latest invoice");
  });
  const common = {
    name: "Cynthia",
    bookingId: 15,
    listingId: 8,
    listingTitle: "Safari Chic 1BR",
    listingType: "stay" as const,
    startDate: "2026-09-21",
    endDate: "2026-09-23",
    totalAmount: 5_000,
    baseAmount: 5_000,
    amountPaid: 0,
    paymentStatus: "awaiting_payment" as const,
    invoiceUrl: "https://affixworld.com/invoice/test",
    appUrl: "https://affixworld.com",
  };

  it("gives an existing host only the active listing action", () => {
    const message = bookingWhatsAppContent({
      ...common,
      role: "host",
      listingStatus: "active",
    });
    expect(message.actions.map(action => action.label)).toEqual([
      "View Listing",
    ]);
    expect(message.actions[0].url).toBe("https://affixworld.com/stays/8");
    expect(message.template.name).toBe("affix_offline_host_active_v1");
  });

  it("gives an incomplete new host password and listing actions", () => {
    const message = bookingWhatsAppContent({
      ...common,
      role: "host",
      listingStatus: "draft",
      setupUrl: "https://affixworld.com/complete-account?token=test",
    });
    expect(message.actions.map(action => action.label)).toEqual([
      "Set My Password",
      "Complete & Go Live",
    ]);
    expect(message.template.name).toBe("affix_offline_host_draft_new_v2");
    expect(message.template.components[0].parameters[0].text).toBe("Cynthia");
  });

  it("gives a new client password, booking, and payment actions", () => {
    const message = bookingWhatsAppContent({
      ...common,
      role: "client",
      listingStatus: "active",
      setupUrl: "https://affixworld.com/complete-account?token=test",
    });
    expect(message.actions.map(action => action.label)).toEqual([
      "Set My Password",
      "Booking & Payment",
    ]);
    expect(message.template.name).toBe("affix_offline_client_booking_new_v2");
    expect(
      message.template.components.slice(1).map(component => component.index)
    ).toEqual(["0", "1"]);
  });

  it("does not give hosts payment actions in reminders", () => {
    const message = reminderWhatsAppContent({
      role: "host",
      name: "Host",
      stageLabel: "24-hour",
      kind: "booking",
      subjectId: 15,
      listingNeedsCompletion: true,
      listingId: 8,
      listingType: "stay",
      invoiceUrl: "https://affixworld.com/invoice/test",
      balance: 5_000,
      appUrl: "https://affixworld.com",
    });
    expect(message.actions.map(action => action.label)).toEqual([
      "Complete & Go Live",
    ]);
  });

  it("reminds an unfinished new host why both setup actions are required", () => {
    const message = reminderWhatsAppContent({
      role: "host",
      name: "Host",
      stageLabel: "24-hour",
      kind: "listing",
      setupUrl: "https://affixworld.com/complete-account?token=test",
      listingNeedsCompletion: true,
      listingId: 8,
      listingType: "stay",
      listingTitle: "Safari Chic 1BR",
      appUrl: "https://affixworld.com",
    });
    expect(message.actions.map(action => action.label)).toEqual([
      "Set My Password",
      "Complete & Go Live",
    ]);
    expect(message.summary).toContain(
      "review and complete the required listing details"
    );
    expect(message.template.name).toBe("affix_offline_listing_new_v2");
  });
});
