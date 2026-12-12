/**
 * Weighted-random ranking for marketplace listings (Stays, Rides, Wears).
 *
 * Pipeline, applied identically across all three verticals (and therefore
 * identically on web and mobile, since both consume the same tRPC queries):
 *
 *   1. Each active listing gets a 0..1 performance score derived from
 *      bookings/purchases, reviews, views, host response rate, and how
 *      complete its profile is.
 *   2. A rotation boost is added for listings that haven't appeared in
 *      results recently, giving every listing a fair shot at exposure
 *      instead of letting the same top performers monopolize page one.
 *   3. Listings are sorted by (score + boost) and then shuffled — afresh on
 *      every request — in small same-standing "bands" so near-equal listings
 *      trade places. Listing pages here fetch a single fixed batch (no
 *      offset-based pagination), so there's no consistency to preserve across
 *      pages; re-shuffling per request is what makes "different order on
 *      different visits" actually visible when someone refreshes the feed.
 */

const ROTATION_BOOST_WINDOW_HOURS = 48; // listings unseen for this long earn the full boost
const ROTATION_BOOST_WEIGHT = 0.25; // max rank-value gain a long-unseen listing can earn
const BAND_SIZE = 5; // listings of similar standing are shuffled together in groups this size
const IMPRESSION_TOUCH_THROTTLE_HOURS = 1; // don't rewrite lastImpressionAt more than this often

const SCORE_WEIGHTS = {
  bookings: 0.30,
  reviews: 0.20,
  views: 0.15,
  responseRate: 0.15,
  completeness: 0.20,
} as const;

export interface ListingMetrics {
  /** Completed/active engagement count — confirmed bookings for stays & rides, purchased units for wears. */
  bookingCount: number;
  /** Average review rating (1-5), or null when the listing has no reviews. */
  avgRating: number | null;
  reviewCount: number;
  viewCount: number;
  /** Host/vendor response rate as a 0-1 fraction, or null when there isn't enough history to measure it. */
  responseRate: number | null;
  /** Profile completeness as a 0-1 fraction (photos, description, amenities, etc). */
  completeness: number;
}

// Normalizes a raw count against the busiest listing in the candidate set, so scores
// reflect "what's strong for this marketplace right now" rather than arbitrary fixed
// thresholds. Log-scaled so that one breakout listing can't flatten everyone else to ~0.
function logNormalize(value: number, max: number): number {
  if (max <= 0 || value <= 0) return 0;
  return Math.log(1 + value) / Math.log(1 + max);
}

/**
 * Composite 0..1 performance score for a single listing. `maxBookingCount` and
 * `maxViewCount` should be the highest values seen across the current candidate
 * set, so the score stays relative to real marketplace activity.
 */
export function scoreListing(metrics: ListingMetrics, maxBookingCount: number, maxViewCount: number): number {
  const bookingScore = logNormalize(metrics.bookingCount, maxBookingCount);
  const viewScore = logNormalize(metrics.viewCount, maxViewCount);

  // Bayesian-style shrinkage toward a neutral midpoint: a single 5-star review
  // shouldn't outrank a 4.6 average built on fifty reviews. Confidence grows
  // with review volume and caps out once there's a reasonable sample size.
  const reviewConfidence = Math.min(metrics.reviewCount / 5, 1);
  const reviewScore = metrics.avgRating === null
    ? 0.5
    : reviewConfidence * (metrics.avgRating / 5) + (1 - reviewConfidence) * 0.5;

  // Listings/hosts without enough history to measure responsiveness get a
  // neutral score rather than being penalized for being new.
  const responseScore = metrics.responseRate ?? 0.5;

  return (
    SCORE_WEIGHTS.bookings * bookingScore +
    SCORE_WEIGHTS.reviews * reviewScore +
    SCORE_WEIGHTS.views * viewScore +
    SCORE_WEIGHTS.responseRate * responseScore +
    SCORE_WEIGHTS.completeness * metrics.completeness
  );
}

function ratioFilled(checks: boolean[]): number {
  if (checks.length === 0) return 1;
  return checks.filter(Boolean).length / checks.length;
}

function hasText(value: unknown, minLength = 1): boolean {
  return typeof value === "string" && value.trim().length >= minLength;
}

function hasItems(value: unknown, minLength = 1): boolean {
  return Array.isArray(value) && value.length >= minLength;
}

/** How "finished" a stay listing's profile looks — encourages hosts to fill it out. */
export function stayCompleteness(stay: {
  description?: string | null;
  photos?: unknown;
  amenities?: unknown;
  houseRules?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  latitude?: string | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
}): number {
  return ratioFilled([
    hasText(stay.description, 50),
    hasItems(stay.photos, 3),
    hasItems(stay.amenities, 1),
    hasText(stay.houseRules),
    hasText(stay.checkInTime) && hasText(stay.checkOutTime),
    stay.latitude != null,
    stay.bedrooms != null,
    stay.bathrooms != null,
  ]);
}

/** How "finished" a ride listing's profile looks. */
export function rideCompleteness(ride: {
  description?: string | null;
  photos?: unknown;
  features?: unknown;
  location?: string | null;
  licensePlate?: string | null;
  vehicleType?: string | null;
  numberOfSeats?: number | null;
}): number {
  return ratioFilled([
    hasText(ride.description, 50),
    hasItems(ride.photos, 3),
    hasItems(ride.features, 1),
    hasText(ride.location),
    hasText(ride.licensePlate),
    hasText(ride.vehicleType),
    ride.numberOfSeats != null,
  ]);
}

/** How "finished" an apparel listing's profile looks. */
export function apparelCompleteness(product: {
  description?: string | null;
  photos?: unknown;
  sizes?: unknown;
  colors?: unknown;
  sku?: string | null;
  compareAtPrice?: string | null;
  discountPercent?: string | null;
}): number {
  return ratioFilled([
    hasText(product.description, 20),
    hasItems(product.photos, 2),
    hasItems(product.sizes, 1),
    hasItems(product.colors, 1),
    hasText(product.sku),
    product.compareAtPrice != null || product.discountPercent != null,
  ]);
}

/** Required customer-facing details for a stay to be published. */
export function stayIsPublishReady(stay: {
  title?: string | null;
  description?: string | null;
  location?: string | null;
  pricePerNight?: string | number | null;
  minimumBookingDays?: number | null;
  maxGuests?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  photos?: unknown;
  amenities?: unknown;
}): boolean {
  return (
    hasText(stay.title) &&
    hasText(stay.description) &&
    hasText(stay.location) &&
    Number(stay.pricePerNight) > 0 &&
    Number(stay.minimumBookingDays) >= 1 &&
    Number(stay.maxGuests) >= 1 &&
    stay.bedrooms != null &&
    stay.bathrooms != null &&
    hasItems(stay.photos, 1) &&
    hasItems(stay.amenities, 1)
  );
}

/** Required customer-facing details for a ride to be published. */
export function rideIsPublishReady(ride: {
  title?: string | null;
  description?: string | null;
  make?: string | null;
  model?: string | null;
  year?: number | null;
  location?: string | null;
  pricePerDay?: string | number | null;
  minimumBookingDays?: number | null;
  vehicleType?: string | null;
  numberOfSeats?: number | null;
  photos?: unknown;
  features?: unknown;
}): boolean {
  return (
    hasText(ride.title) &&
    hasText(ride.description) &&
    hasText(ride.make) &&
    hasText(ride.model) &&
    Number(ride.year) > 0 &&
    hasText(ride.location) &&
    Number(ride.pricePerDay) > 0 &&
    Number(ride.minimumBookingDays) >= 1 &&
    hasText(ride.vehicleType) &&
    Number(ride.numberOfSeats) >= 1 &&
    hasItems(ride.photos, 1) &&
    hasItems(ride.features, 1)
  );
}

export interface ScoredListing<T> {
  item: T;
  score: number;
  lastImpressionAt: Date | string | null;
}

// Fisher-Yates shuffle using true randomness — re-rolled on every call, so
// every request can produce a different ordering for same-standing listings.
function shuffle<T>(items: T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function toMillis(value: Date | string | null): number | null {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isNaN(ms) ? null : ms;
}

// Listings that haven't appeared in results recently earn a placement boost
// that scales up to ROTATION_BOOST_WEIGHT the longer they've gone unseen —
// this is what guarantees fair exposure across the marketplace over time.
function rotationBoost(lastImpressionAt: Date | string | null, now: number): number {
  const lastMs = toMillis(lastImpressionAt);
  if (lastMs === null) return ROTATION_BOOST_WEIGHT; // never shown — jump the queue
  const hoursSince = Math.max(now - lastMs, 0) / 3_600_000;
  return Math.min(hoursSince / ROTATION_BOOST_WINDOW_HOURS, 1) * ROTATION_BOOST_WEIGHT;
}

/**
 * Orders listings by performance + fair-rotation, then shuffles same-standing
 * listings amongst each other so results don't always read in upload order
 * and don't feel statically "rigged" toward the same handful of listings.
 */
export function rankAndRotate<T>(scored: ScoredListing<T>[], now: number = Date.now()): T[] {
  if (scored.length <= 1) return scored.map((s) => s.item);

  const ranked = scored
    .map((entry) => ({ entry, rankValue: entry.score + rotationBoost(entry.lastImpressionAt, now) }))
    .sort((a, b) => b.rankValue - a.rankValue);

  const result: T[] = [];
  for (let i = 0; i < ranked.length; i += BAND_SIZE) {
    const band = ranked.slice(i, i + BAND_SIZE);
    for (const { entry } of shuffle(band)) result.push(entry.item);
  }
  return result;
}

/**
 * Whether a listing's "last shown" timestamp is stale enough to refresh.
 * Throttled so popular listings shown repeatedly within a short window don't
 * generate a write on every single page load.
 */
export function needsImpressionTouch(lastImpressionAt: Date | string | null, now: number = Date.now()): boolean {
  const lastMs = toMillis(lastImpressionAt);
  if (lastMs === null) return true;
  return (now - lastMs) / 3_600_000 >= IMPRESSION_TOUCH_THROTTLE_HOURS;
}
