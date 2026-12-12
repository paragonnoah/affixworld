import { ChevronLeft } from "lucide-react";
import AffixLogoMark from "@/components/AffixLogoMark";

export default function Refund() {
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b sticky top-0 bg-background z-10">
        <div className="container flex items-center h-16 gap-4">
          <a href="/" className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors">
            <ChevronLeft className="w-5 h-5" />
            <span>Back</span>
          </a>
          <a href="/" className="ml-auto">
            <AffixLogoMark height={36} />
          </a>
        </div>
      </div>

      <div className="container max-w-3xl py-12 px-4">
        <h1 className="text-4xl font-bold mb-2">Refund & Cancellation Policy</h1>
        <p className="text-muted-foreground mb-10">Last updated: May 2026</p>

        <div className="prose prose-slate max-w-none space-y-8 text-foreground">

          <section>
            <h2 className="text-xl font-semibold mb-3">1. Overview</h2>
            <p className="text-muted-foreground leading-relaxed">
              This Refund & Cancellation Policy explains how cancellations, refunds, and returns are handled across Affix Stay, Affix Ride, and Affix Wear (Royale Wear). It should be read alongside our{" "}
              <a href="/terms" className="text-accent hover:underline font-medium">Terms & Conditions</a>. By making a booking or purchase on Affix, you agree to the terms set out below.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">2. Stays & Rides — Booking Cancellations</h2>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
              <li>If a booking request has not yet been approved by the host, or payment has not yet been made, you may cancel it at any time at no cost directly from your dashboard.</li>
              <li>Once a host has approved a booking and payment has been made, the booking is confirmed and held in escrow. Cancelling a confirmed booking requires the host's agreement, since hosts set their own cancellation terms for their individual listings — review these on the listing page before booking.</li>
              <li>If a host cancels a confirmed booking, the full amount paid is refunded to the guest.</li>
              <li>Hosts who cancel confirmed bookings repeatedly may face account suspension, as stated in our Terms & Conditions.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">3. Escrow Protection</h2>
            <p className="text-muted-foreground leading-relaxed">
              All stay and ride payments are held securely in escrow rather than paid directly to the host upfront. Funds are only released to the host after you confirm check-in. This protects guests from paying for a stay or ride that doesn't materialise, and protects hosts from chargebacks after a service has been delivered.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">4. Check-in Confirmation & Disputes</h2>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
              <li>When you check in, you'll be asked to confirm on the platform that the property or vehicle matches what was listed.</li>
              <li>You have <strong>30 minutes</strong> from the moment you confirm check-in to raise a dispute (e.g. the listing was misrepresented, unsafe, or materially different from what was booked) before funds are released to the host.</li>
              <li>If a dispute is raised within this window, Affix will review the case and may pause the payout pending mediation between guest and host, as described in our Terms & Conditions.</li>
              <li>If no dispute is raised within 30 minutes of check-in confirmation, the booking is treated as successfully completed and the host's payout proceeds.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">5. Refund Processing Times (Stays & Rides)</h2>
            <p className="text-muted-foreground leading-relaxed">
              Approved refunds for stays and rides are returned to your original payment method (M-Pesa, card, or bank, depending on how you paid). Refunds are typically processed within 3–7 business days of approval, though actual crediting times depend on your payment provider.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">6. Affix Wear (Royale Wear) — Order Cancellations</h2>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
              <li>You can cancel an order from your dashboard at any time before it has been shipped or marked ready for delivery.</li>
              <li>Once an order has shipped, it can no longer be cancelled — see the returns section below instead.</li>
              <li>Custom or made-to-measure pieces may have already entered production once confirmed; cancellation of such items is subject to admin review.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">7. Affix Wear — Returns & Refunds</h2>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
              <li>If you receive an item that is defective, damaged in transit, or materially different from what you ordered (wrong size, colour, or item), contact us within 48 hours of delivery to request a return or refund.</li>
              <li>Items must be unworn, unwashed, and returned with original tags/packaging where applicable.</li>
              <li>Once a returned item is inspected and the issue confirmed, you may choose a replacement, store credit, or a refund to your original payment method.</li>
              <li>Refunds for approved returns are processed within 5–10 business days of the returned item being received and inspected.</li>
              <li>Change-of-mind returns (e.g. you simply no longer want the item) are handled at Affix's discretion and may incur delivery and handling costs.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">8. Non-Refundable Fees</h2>
            <p className="text-muted-foreground leading-relaxed">
              Platform service fees charged to guests, and commissions charged to hosts, are not refundable once a booking has been confirmed or an order has shipped, except where Affix determines in its discretion that the cancellation or return was caused by an error or failure on the platform's or host's/seller's part.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">9. How to Request a Cancellation or Refund</h2>
            <p className="text-muted-foreground leading-relaxed">
              Cancellations can be initiated directly from your bookings or orders dashboard. For refund requests, disputes, or anything that needs a human to look at it, reach out to our support team on WhatsApp at{" "}
              <a href="https://wa.me/+254797648396" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline font-medium">+254 797 648396</a>{" "}
              or by email at{" "}
              <a href="mailto:hello@affixworld.com" className="text-accent hover:underline font-medium">hello@affixworld.com</a>. Please include your booking or order reference number.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">10. Fraud & Abuse</h2>
            <p className="text-muted-foreground leading-relaxed">
              Affix monitors for abuse of our refund and dispute process, including false damage claims, repeated change-of-mind returns, and coordinated chargeback fraud. Accounts found abusing this policy may have refund privileges restricted or their account suspended, in line with our Terms & Conditions.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">11. Changes to This Policy</h2>
            <p className="text-muted-foreground leading-relaxed">
              We may update this Refund & Cancellation Policy from time to time to reflect changes in how the platform operates. Material changes will be communicated to registered users by email. Continued use of the platform after changes take effect constitutes acceptance of the revised policy.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">12. Contact</h2>
            <p className="text-muted-foreground leading-relaxed">
              For questions about this policy, contact us at{" "}
              <a href="mailto:hello@affixworld.com" className="text-accent hover:underline font-medium">
                hello@affixworld.com
              </a>.
            </p>
          </section>

        </div>

        <div className="mt-12 pt-8 border-t text-center space-x-6">
          <a href="/terms" className="text-accent font-semibold hover:underline">Terms & Conditions →</a>
          <a href="/privacy" className="text-accent font-semibold hover:underline">Privacy Policy →</a>
        </div>
      </div>
    </div>
  );
}
