# Stay and ride inclusive pricing

Implementation date: 2026-09-19.

Client prices include the existing 5% of the host rate plus an admin-set fixed KSh markup per night/day. The host fee remains 10% of the host rate. Markup defaults to zero. Example per unit: host rate 10,000; markup 1,000; customer price 11,500; host payout 9,000; platform earnings 2,500. Currency is rounded in cents per unit so listing and booking totals agree. Optional ride-driver rates include their 5% in the displayed amount as well.

Admin: Stays/Rides listing cards now contain a markup input, save action, customer-price preview, host payout and platform earnings. Analytics uses actual stored client fees, host fees and markup, rather than estimating fee proportions.

Public APIs return inclusive listing rates and omit internal markup. Host listing and booking APIs preserve the host rate and omit markup and the client's fee. Hosts can of course visit the public website and see advertised prices; the private margin breakdown is not supplied to host dashboards. Customer booking views show only total pricing. Search price filters use inclusive rates.

Startup adds zero-default DECIMAL(10,2) `platformMarkup` columns to stays, rides and bookings. Existing booking prices are retained. New bookings snapshot markup so later listing changes do not reprice them. Existing match-offer base-amount behavior is retained, with inclusive customer presentation and markup accounting.

Booking escrow already holds the net host amount; the release path now uses booking basePrice minus hostFee instead of deducting 10% a second time. Host wallet/earnings displays use net booking amounts. No historical wallet balances are rewritten.

Files: shared/bookingPricing.ts, drizzle/schema.ts, server/_core/index.ts, server/routers.ts, server/db.ts, client/src/pages/AdminPanel.tsx, StayDetail.tsx, RideDetail.tsx, Dashboard.tsx, Terms.tsx, and server/bookingPricing.test.ts.

Validation: 67 tests passed; production build passed. Type checker reports pre-existing errors; no new pricing-file errors. Focused tests cover accounting equality, multi-night and fractional driver rounding, server-generated booking snapshots, admin access restrictions, public/host projections, and booking ownership.

Live deployment verification: release `index-eSQ2Csss.js` loaded after restart. Created temporary admin-owned draft stay 11 and ride 8 (never published to browsing lists). Used both actual admin markup inputs and Save markup buttons. Stay: host rate 10,000, markup 1,000, public rate 11,500; 3-night client page total 34,500. Ride: host rate 5,000, markup 750, public rate 6,000; 2-day client page total 12,000. Anonymous customer pages showed no fee/markup rows. Public APIs omitted markup; host APIs retained original rates and omitted markup. Search price filters passed live, and admin earnings components reconciled. Anonymous markup update returned 401. No payments or real customer bookings were initiated. Temporary draft listings were removed after persistence checks.
