import { ChevronLeft } from "lucide-react";
import AffixLogoMark from "@/components/AffixLogoMark";

export default function Terms() {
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
        <h1 className="text-4xl font-bold mb-2">Terms & Conditions</h1>
        <p className="text-muted-foreground mb-10">Last updated: May 2026</p>

        <div className="prose prose-slate max-w-none space-y-8 text-foreground">

          <section>
            <h2 className="text-xl font-semibold mb-3">1. Acceptance of Terms</h2>
            <p className="text-muted-foreground leading-relaxed">
              By accessing or using the Affix platform ("Affix", "we", "us") — available at affixworld.com — you agree to be bound by these Terms & Conditions. If you do not agree, please do not use our platform. These terms apply to all visitors, users, hosts, and guests.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">2. About Affix</h2>
            <p className="text-muted-foreground leading-relaxed">
              Affix is a Kenyan marketplace platform offering three services:
            </p>
            <ul className="list-disc pl-6 mt-2 space-y-1 text-muted-foreground">
              <li><strong>Affix Stay</strong> — short-term and long-term property rentals</li>
              <li><strong>Affix Ride</strong> — vehicle hire and car rental listings</li>
              <li><strong>Affix Wear (Royale Wear)</strong> — fashion and apparel retail</li>
            </ul>
            <p className="text-muted-foreground leading-relaxed mt-3">
              Affix acts as an intermediary between hosts/sellers and guests/buyers. We are not a party to any rental agreement or sale contract between users.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">3. User Accounts</h2>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
              <li>You must be at least 18 years old to create an account.</li>
              <li>You are responsible for maintaining the security of your account credentials.</li>
              <li>You agree to provide accurate, current, and complete information during registration.</li>
              <li>One person may not maintain more than one active account without prior written consent from Affix.</li>
              <li>Affix reserves the right to suspend or terminate accounts that violate these terms.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">4. Bookings & Payments</h2>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
              <li>All booking requests are subject to host approval.</li>
              <li>Payments are processed through our integrated PesaPal payment gateway.</li>
              <li>Stay and ride prices shown to guests include platform charges. Hosts are charged 10% of their agreed booking rate on completed bookings.</li>
              <li>Funds are held in escrow until the booking is confirmed by the guest, then released to the host after the hold period.</li>
              <li>Cancellation policies are set by individual hosts. Please review them before booking.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">5. Host Responsibilities</h2>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
              <li>Hosts must ensure their listings are accurate and up to date.</li>
              <li>Hosts are solely responsible for compliance with local laws, including short-term rental regulations.</li>
              <li>Hosts must honour confirmed bookings. Repeated cancellations may result in account suspension.</li>
              <li>Hosts must not discriminate against guests on any protected grounds.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">6. Guest Responsibilities</h2>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
              <li>Guests must treat listed properties and vehicles with care.</li>
              <li>Guests are liable for any damage caused during their stay or rental period.</li>
              <li>Guests must not exceed the maximum guest count stated in the listing.</li>
              <li>Any illegal activity on a listed property is grounds for immediate termination of the booking and the account.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">7. Referral Programme</h2>
            <p className="text-muted-foreground leading-relaxed">
              Affix operates a referral programme where users earn commissions for referring new users who complete bookings or purchases. Affix reserves the right to modify rates, pause, or terminate the programme at any time. Commission fraud or abuse (e.g. self-referrals, fake accounts) will result in forfeiture of all earnings and account termination.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">8. Prohibited Activities</h2>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
              <li>Circumventing the platform to avoid service fees.</li>
              <li>Posting false, misleading, or fraudulent listings.</li>
              <li>Harassing, threatening, or abusing other users.</li>
              <li>Using the platform for any unlawful purpose.</li>
              <li>Scraping, reverse-engineering, or otherwise misusing the platform's technical systems.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">9. Intellectual Property</h2>
            <p className="text-muted-foreground leading-relaxed">
              All content on Affix — including logos, branding, UI design, and written copy — is the intellectual property of Affix. You may not reproduce, distribute, or create derivative works without prior written permission.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">10. Limitation of Liability</h2>
            <p className="text-muted-foreground leading-relaxed">
              To the maximum extent permitted by Kenyan law, Affix shall not be liable for any indirect, incidental, special, or consequential damages arising from use of the platform. Our total liability shall not exceed the total fees paid by you in the six months prior to the claim.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">11. Dispute Resolution</h2>
            <p className="text-muted-foreground leading-relaxed">
              In the event of a dispute between a host and guest, Affix may act as a mediator at our discretion. Disputes not resolved through mediation shall be subject to the jurisdiction of the Kenyan courts.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">12. Payment Protection &amp; Platform Safety</h2>
            <p className="text-muted-foreground leading-relaxed mb-3">
              Affix uses an escrow payment system to protect all transactions. Payments are held securely until the stay or rental is confirmed by the guest after check-in. The following rules apply to all users:
            </p>
            <div className="bg-green-50 border border-green-200 rounded-xl p-4 space-y-2 mb-3">
              <p className="font-semibold text-green-800 text-sm">Your booking is protected by Affix and payments are protected by escrow.</p>
              <p className="text-sm text-green-700">🔒 Never pay outside the Affix platform — all legitimate bookings are processed through Affix only.</p>
              <p className="text-sm text-green-700">🚫 Bookings made outside the Affix platform are not covered by our protection policies, dispute resolution, or escrow guarantees.</p>
              <p className="text-sm text-green-700">⚠️ Affix cannot guarantee the quality, safety, or authenticity of stays or rides booked externally or arranged through direct communication outside the platform.</p>
              <p className="text-sm text-green-700">📵 Host contact details (phone numbers, personal emails, and addresses) are only shared after payment has been completed and a booking is confirmed.</p>
            </div>
            <p className="text-muted-foreground leading-relaxed">
              Any host found soliciting payments outside the Affix platform will have their account suspended. Any guest found attempting to circumvent platform fees will have their booking rights revoked. Affix reserves the right to remove any user found violating this policy.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">14. Changes to Terms</h2>
            <p className="text-muted-foreground leading-relaxed">
              We may update these Terms & Conditions from time to time. We will notify registered users by email of material changes. Continued use of the platform after changes take effect constitutes acceptance of the revised terms.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">15. Contact</h2>
            <p className="text-muted-foreground leading-relaxed">
              For questions about these terms, contact us at{" "}
              <a href="mailto:hello@affixworld.com" className="text-accent hover:underline font-medium">
                hello@affixworld.com
              </a>.
            </p>
          </section>

        </div>

        <div className="mt-12 pt-8 border-t text-center space-x-6">
          <a href="/privacy" className="text-accent font-semibold hover:underline">Privacy Policy →</a>
          <a href="/refund" className="text-accent font-semibold hover:underline">Refund Policy →</a>
        </div>
      </div>
    </div>
  );
}
