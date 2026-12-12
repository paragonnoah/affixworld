import { ChevronLeft } from "lucide-react";
import AffixLogoMark from "@/components/AffixLogoMark";

export default function Privacy() {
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
        <h1 className="text-4xl font-bold mb-2">Privacy Policy</h1>
        <p className="text-muted-foreground mb-10">Last updated: May 2026</p>

        <div className="prose prose-slate max-w-none space-y-8 text-foreground">

          <section>
            <h2 className="text-xl font-semibold mb-3">1. Introduction</h2>
            <p className="text-muted-foreground leading-relaxed">
              Affix ("we", "our", "us") is committed to protecting your personal information. This Privacy Policy explains what data we collect, how we use it, and your rights regarding that data when you use our platform at affixworld.com.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">2. Information We Collect</h2>
            <p className="text-muted-foreground font-medium mb-2">Information you provide directly:</p>
            <ul className="list-disc pl-6 space-y-1 text-muted-foreground mb-4">
              <li>Full name and email address (on registration)</li>
              <li>Phone number (optional, used for host contact and withdrawals)</li>
              <li>Payment and bank account details (for hosts requesting withdrawals)</li>
              <li>Property, vehicle, and product listing details (for hosts and sellers)</li>
              <li>Messages, booking requests, and special requests</li>
            </ul>
            <p className="text-muted-foreground font-medium mb-2">Information collected automatically:</p>
            <ul className="list-disc pl-6 space-y-1 text-muted-foreground">
              <li>IP address and device information</li>
              <li>Browser type and session data</li>
              <li>Pages visited and features used on our platform</li>
              <li>Referral source (if you joined via a referral link)</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">3. How We Use Your Information</h2>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
              <li>To create and manage your account</li>
              <li>To process bookings, payments, and payouts</li>
              <li>To send transactional emails (booking confirmations, receipts, OTP codes)</li>
              <li>To notify you of platform activity (new bookings, approvals, messages)</li>
              <li>To run and track the referral programme</li>
              <li>To improve platform performance and detect fraud</li>
              <li>To comply with legal and regulatory obligations</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">4. Sharing Your Information</h2>
            <p className="text-muted-foreground leading-relaxed mb-3">
              We do not sell your personal information. We share it only in these circumstances:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
              <li><strong>With hosts/guests:</strong> When a booking is made, your name is shared with the other party to facilitate the stay or rental.</li>
              <li><strong>With payment processors:</strong> Payment details are shared with PesaPal to process transactions securely.</li>
              <li><strong>With service providers:</strong> We use third-party services for email delivery (SMTP) and hosting. These providers are bound by data protection agreements.</li>
              <li><strong>Legal requirements:</strong> We may disclose data if required by Kenyan law or a valid court order.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">5. Data Retention</h2>
            <p className="text-muted-foreground leading-relaxed">
              We retain your personal data for as long as your account is active or as needed to provide our services. You may request deletion of your account and associated data at any time by contacting us. We may retain certain data for up to 7 years where required by law (e.g. financial transaction records).
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">6. Cookies & Tracking</h2>
            <p className="text-muted-foreground leading-relaxed">
              We use session cookies to keep you signed in and to remember your preferences. We do not use third-party advertising cookies. Our platform may log browser console errors and network requests internally to help diagnose technical issues — this data is not shared externally.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">7. Security</h2>
            <p className="text-muted-foreground leading-relaxed">
              We take reasonable technical and organisational measures to protect your data against unauthorised access, loss, or disclosure. Passwords are hashed using bcrypt and are never stored in plain text. All connections are encrypted via HTTPS/SSL.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">8. Your Rights</h2>
            <p className="text-muted-foreground leading-relaxed mb-3">
              Under the Kenya Data Protection Act (2019), you have the right to:
            </p>
            <ul className="list-disc pl-6 space-y-1 text-muted-foreground">
              <li>Access the personal data we hold about you</li>
              <li>Correct inaccurate or incomplete data</li>
              <li>Request deletion of your data ("right to be forgotten")</li>
              <li>Object to or restrict certain processing of your data</li>
              <li>Data portability — receive your data in a structured format</li>
            </ul>
            <p className="text-muted-foreground leading-relaxed mt-3">
              To exercise any of these rights, email us at{" "}
              <a href="mailto:privacy@affixworld.com" className="text-accent hover:underline font-medium">
                privacy@affixworld.com
              </a>.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">9. Children's Privacy</h2>
            <p className="text-muted-foreground leading-relaxed">
              Affix is not directed at children under the age of 18. We do not knowingly collect personal information from minors. If you believe a minor has registered an account, please contact us immediately and we will remove the data.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">10. Third-Party Links</h2>
            <p className="text-muted-foreground leading-relaxed">
              Our platform may contain links to third-party websites (e.g. WhatsApp, payment providers). We are not responsible for the privacy practices of those sites and encourage you to read their respective privacy policies.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">11. Changes to This Policy</h2>
            <p className="text-muted-foreground leading-relaxed">
              We may update this Privacy Policy periodically. We will notify users of significant changes by email. Continued use of the platform after changes are posted constitutes acceptance of the revised policy.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">12. Contact Us</h2>
            <p className="text-muted-foreground leading-relaxed">
              For any privacy-related questions or concerns, contact us at:
            </p>
            <div className="mt-3 p-4 bg-muted/40 rounded-lg text-sm text-muted-foreground space-y-1">
              <p className="font-semibold text-foreground">Affix Platform</p>
              <p>Email: <a href="mailto:privacy@affixworld.com" className="text-accent hover:underline">privacy@affixworld.com</a></p>
              <p>Website: <a href="https://affixworld.com" className="text-accent hover:underline">affixworld.com</a></p>
              <p>Location: Nairobi, Kenya</p>
            </div>
          </section>

        </div>

        <div className="mt-12 pt-8 border-t text-center space-x-6">
          <a href="/terms" className="text-accent font-semibold hover:underline">Terms & Conditions →</a>
          <a href="/refund" className="text-accent font-semibold hover:underline">Refund Policy →</a>
        </div>
      </div>
    </div>
  );
}
