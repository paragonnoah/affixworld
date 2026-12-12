# Affix booking rules, pricing and platform review — 19 September 2026

## Implemented

- Required minimum booking days (integer 1–365) in host, legacy vendor and admin stay/ride creation. Editable afterward. Existing listings migrate to one day; booking endpoints enforce the listing minimum before creating any booking or notification.
- Strict calendar-date validation and stay guest-capacity checks.
- Weekly discounts from 7 days; monthly discounts from 28 days. The selected host discount applies to the entire inclusive price: host rate, client 5%, markup and any selected driver charge. Host 10% commission scales with the discounted host price. Clients see one total; hosts do not receive markup fields.
- Affix Match offers now price the full duration and use the same minimum/discount rules. Expired/non-pending offers cannot be accepted. Host offers must use their own matching listing. Existing accepted bookings retain their stored total.
- Lazy page bundles; 30-second query freshness; no focus-triggered refetch; fewer retries for invalid/unauthorized requests; inactive admin tabs do not fetch their data. Removed production debug collector and duplicate font import.
- Content-hashed JavaScript/CSS now receives a one-year immutable browser cache, while page HTML remains uncached and missing chunks return 404. This avoids downloading unchanged bundles on every visit.
- All Affix logos use exact transparent black/orange masks extracted from the original 700×260 artwork. Black artwork remains black on light surfaces and becomes white on dark surfaces; source orange stays `#EF5A25`. Perspective motion and an artwork-shaped moving light provide the animation without a cast shadow. Full-page loading states use the same animation, with reduced-motion support.
- Empty stay/ride/apparel searches no longer substitute demo listings. Network failures display a retry action. Clearing stay filters restores the correct defaults.
- Cart input no longer demands unused client-provided price/name, fixing collection add-to-cart requests; quantities reject invalid values.
- Order and order-item access requires owner/admin. Hosts can access calendar prices only for their own listings, and client profiles only for their bookings.
- Password hashes removed from account/login/register/admin-user responses. Logout clears cached private query data; account rendering no longer writes user data to local storage.
- Fixed the enquiry-email name argument and pre-existing TypeScript errors.
- Added a sitewide `Developed by` credit with the animated Affix mark linked to `https://afixwebadvert.co.ke/`, including keyboard focus and accessible link text.
- Replaced the generic favicon with a transparent 128×128 crop of the first Affix symbol.
- Fixed Royale Wear's four audience tabs at mobile widths. Product images now lazy-load and decode asynchronously, product code/data prefetches on hover, focus or touch, and product/catalog queries reuse cached data.
- Batched set-component loading for Royale Wear listings, replacing one database lookup per set with a fixed pair of bulk lookups.

## Local verification

- `pnpm check`: passed (previous baseline contained 20 errors).
- `pnpm test`: 94 tests passed across 8 files, including existing inbox/call suites.
- `pnpm build`: passed. Main JS: 3,009,944 → 754,010 bytes (74.95% reduction). Admin remains a separate ~1.01 MB bundle; further splitting remains an opportunity.
- Fractional-cent tests reconcile customer totals with host payout plus platform earnings, including driver charges.
- Example: KSh 10,000 host rate + KSh 1,000 markup → KSh 11,500 inclusive daily/nightly price. Seven days with 10% weekly discount = KSh 72,450; discounted markup KSh 6,300; host payout KSh 56,700; platform earnings KSh 15,750. Twenty-eight days with 20% monthly discount = KSh 257,600; discounted markup KSh 22,400.

## Live verification

Deployment completed. Live API checks created temporary admin-owned draft stay/ride fixtures and verified: missing minimum rejected (400); three-day minimum persisted; customer rate KSh 11,500 and host rate KSh 10,000; markup absent from customer and host payloads; two-day booking rejected before insertion. Rendered stay and ride pages showed KSh 72,450 at 7 days/10% and KSh 257,600 at 28 days/20%, with no separate 5% or markup line. Both fixtures were deleted after testing and a final query confirmed zero matching test listings.

The second live release verified two rendered animated logos on the home page, loaded 700px source artwork, active 3D and trace keyframes, no horizontal overflow at desktop or 375px mobile, and no console warnings/errors. The admin mobile layout displayed the animated brand and the new minimum/markup controls correctly. Visual regression remains inconclusive because the repository has no committed screenshot baseline.

The logo transparency correction was then verified independently on mobile light and dark surfaces. The rendered wrapper is transparent; light surfaces compute the ink face as `rgb(5,5,5)`, dark admin surfaces compute it as white, and both compute orange as the unchanged source `rgb(239,90,37)`. The requested rollback removes the offset depth and cast-shadow layers while retaining the single tracing-light animation. The live full-screen loader covered the 375×812 viewport and its content center matched the viewport center on both axes. Both pages had no overflow and no console warnings/errors.

The footer, favicon and Royale Wear release was verified at 375×812. The Kids tab ended at 359px inside the 375px viewport, the page had no horizontal overflow, all 20 catalog images used lazy loading and asynchronous decoding, and the batched initial apparel request completed in about 589ms in the sampled browser session. Product prefetch returned before navigation, the product detail rendered without a loading overlay, and the browser console had no warnings or errors. The favicon returned `image/png`, 7,062 bytes, at 128×128. The footer link resolved to the requested external URL on both catalog and product-detail routes.

Previous live homepage sample: DOM/load about 48.76s, main JS download 47.26s. First uncached optimized sample: DOM/load about 26.31s, main JS download 24.55s. Final uncached sample: DOM/load 2.32s, TTFB 0.35s and main JS 1.86s. Decoded JS fell from 3,009,944 to about 755,000 bytes. These single samples show large network variability and are not a controlled speed benchmark. Live response headers confirm immutable caching for hashed assets and no-cache for HTML.

## Recommended next work

1. Add a staging environment with seeded host/client/admin accounts, automated booking/payment-provider sandbox journeys and a release gate. Keep live smoke checks after every deployment.
2. Record real page-load, API latency and error measurements; alert on failed payments, webhook delivery and login errors. Split the large admin module by tab next.
3. Strengthen booking inventory with transactional date locking and payment/escrow idempotency tests. Review all order shipping costs against server-owned delivery rules.
4. Replace remaining placeholder dashboard revenue/growth figures with reconciled ledger-based metrics; add an admin audit trail for markup, discounts and payouts.
5. Add listing-quality checks, clear cancellation terms before booking, and calendar sync health/status indicators for hosts.

This is a targeted review of booking, pricing, catalog, account-access and loading paths, not a certification that every platform flow is bug-free. No real customer booking or payment is needed for the live tests. WhatsApp calling remains subject to the previously reported Meta eligibility/payment restriction.
