import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  sendOfflineBookingInvite,
  sendOnboardingReminder,
  sendManualBookingInvoice,
} from "./lib/email";

const created: string[] = [];

async function preview(run: () => Promise<void>) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "affix-email-test-"));
  created.push(dir);
  process.env.EMAIL_PREVIEW_DIR = dir;
  await run();
  const [file] = await readdir(dir);
  return readFile(path.join(dir, file), "utf8");
}

afterEach(async () => {
  delete process.env.EMAIL_PREVIEW_DIR;
  await Promise.all(created.splice(0).map(dir => rm(dir, { recursive: true, force: true })));
});

const booking = {
  toEmail: "host@example.com",
  toName: "Host",
  role: "host" as const,
  listingTitle: "Toyota Esquire",
  bookingType: "ride" as const,
  startDate: "2026-10-03",
  endDate: "2026-10-06",
  totalAmount: 10_000,
  baseAmount: 10_000,
  bookingId: 42,
  listingId: 11,
  invoiceUrl: "https://affixworld.com/invoice/example",
  paymentStatus: "awaiting_payment" as const,
  amountPaid: 0,
};

describe("offline email actions", () => {
  it("labels an edited manual invoice as an update", async () => {
    const html = await preview(() => sendManualBookingInvoice({
      toEmail: "client@example.com", toName: "Client", manualBookingId: 9,
      invoiceUrl: "https://affixworld.com/invoice/example", totalAmount: 5000,
      amountPaid: 1000, updated: true,
      items: [{ description: "Airport transfer", quantity: 1, unitPrice: 5000, lineTotal: 5000 }],
    }));
    expect(html).toContain("service booking was updated");
    expect(html).toContain("We have updated your service booking");
  });
  it("links an existing active listing publicly without setup or completion actions", async () => {
    const html = await preview(() =>
      sendOfflineBookingInvite({ ...booking, listingStatus: "active" })
    );
    expect(html).toContain('href="https://affixworld.com/rides/11"');
    expect(html).toContain("View Listing");
    expect(html).not.toContain("Set My Password");
    expect(html).not.toContain("Complete My Listing & Go Live");
  });

  it("shows both exact setup and editor actions for an incomplete host", async () => {
    const html = await preview(() =>
      sendOfflineBookingInvite({
        ...booking,
        listingStatus: "draft",
        setupUrl: "https://affixworld.com/complete-account?token=test-token",
      })
    );
    expect(html).toContain('href="https://affixworld.com/complete-account?token=test-token"');
    expect(html).toContain("Set My Password");
    expect(html).toContain('href="https://affixworld.com/host?listingId=11&listingType=ride"');
    expect(html).toContain("Complete My Listing & Go Live");
  });

  it("never includes client payment actions in host onboarding reminders", async () => {
    const html = await preview(() =>
      sendOnboardingReminder({
        toEmail: "host@example.com",
        toName: "Host",
        role: "host",
        setupUrl: "https://affixworld.com/complete-account?token=test-token",
        listingNeedsCompletion: true,
        listingId: 11,
        listingType: "ride",
        bookingId: 42,
        stageLabel: "24-hour",
        invoiceUrl: "https://affixworld.com/invoice/example",
        balance: 10_000,
        kind: "booking",
      })
    );
    expect(html).toContain("Set My Password");
    expect(html).toContain("Complete My Listing & Go Live");
    expect(html).not.toContain("Complete Payment");
    expect(html).not.toContain("invoice/example");
  });
});
