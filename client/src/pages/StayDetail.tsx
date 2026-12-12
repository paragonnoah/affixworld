import {
  earliestEndDate,
  durationDiscount,
  discountedTotal,
} from "@shared/bookingRules";
import { useState, useEffect } from "react";
import { useRoute, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  MapPin,
  Users,
  Bed,
  Bath,
  Wifi,
  ChevronLeft,
  ChevronRight,
  Heart,
  Share2,
  ShieldCheck,
  AlertTriangle,
  Flag,
} from "lucide-react";
import PremiumHeader from "@/components/PremiumHeader";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { ksh, discountPct, imgProxy } from "@/lib/currency";
import {
  PesapalCheckout,
  type PesapalFields,
} from "@/components/PesapalCheckout";
import { useSeo } from "@/lib/seo";
import { AffixLoader } from "@/components/AffixLogoMark";
import { isPosPickingActive, submitPosPickedListing } from "@/lib/posPicker";

const CHECK_IN_TIMES = [
  "Flexible",
  "00:00",
  "01:00",
  "02:00",
  "03:00",
  "04:00",
  "05:00",
  "06:00",
  "07:00",
  "08:00",
  "09:00",
  "10:00",
  "11:00",
  "12:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
  "18:00",
  "19:00",
  "20:00",
  "21:00",
  "22:00",
  "23:00",
];

function SafetyBanner() {
  return (
    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 mb-6">
      <ShieldCheck className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
      <div className="text-sm">
        <p className="font-semibold text-amber-900 mb-1">
          Your booking is protected by Affix
        </p>
        <ul className="text-amber-800 space-y-0.5 text-xs">
          <li>🔒 Never pay outside the Affix platform</li>
          <li>🚫 Bookings made outside Affix are not protected</li>
          <li>⚠️ Affix cannot guarantee stays booked externally</li>
          <li>
            📵 Host contact details are only shared after payment is completed
          </li>
        </ul>
      </div>
    </div>
  );
}

function ReportModal({
  stayId,
  onClose,
}: {
  stayId: number;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const createReport = trpc.reports.create.useMutation({
    onSuccess: () => {
      toast.success("Report submitted. Thank you for keeping Affix safe.");
      onClose();
    },
    onError: e => toast.error(e.message),
  });
  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <Card className="w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-4">
          <Flag className="w-5 h-5 text-red-500" />
          <h3 className="font-semibold text-lg">Report a Safety Issue</h3>
        </div>
        <div className="space-y-3">
          <div>
            <Label className="text-sm font-medium mb-1 block">
              What happened?
            </Label>
            <select
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={reason}
              onChange={e => setReason(e.target.value)}
            >
              <option value="">Select a reason…</option>
              <option value="off_platform_payment">
                Host requested payment outside Affix
              </option>
              <option value="contact_sharing">
                Host shared contact details before payment
              </option>
              <option value="external_booking">
                Host requested external booking
              </option>
              <option value="suspicious_behaviour">Suspicious behaviour</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <Label className="text-sm font-medium mb-1 block">
              Additional details (optional)
            </Label>
            <Textarea
              placeholder="Describe what happened…"
              value={details}
              onChange={e => setDetails(e.target.value)}
              className="min-h-[80px]"
            />
          </div>
          <div className="flex gap-2 pt-2">
            <Button
              className="flex-1 bg-red-600 text-white hover:bg-red-700"
              disabled={!reason || createReport.isPending}
              onClick={() =>
                createReport.mutate({
                  targetType: "stay",
                  targetId: stayId,
                  reason,
                  details: details || undefined,
                })
              }
            >
              {createReport.isPending ? "Submitting…" : "Submit Report"}
            </Button>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default function StayDetail() {
  const [, params] = useRoute("/stays/:id");
  const [, setLocation] = useLocation();
  const stayId = params?.id ? parseInt(params.id) : null;
  const posPicking = isPosPickingActive();
  const handleAddListing = () => {
    if (!stayId) return;
    submitPosPickedListing({ type: "stay", listingId: stayId });
    toast.success("Listing added to the offline booking");
    setLocation("/admin");
  };

  // Detect ?bookingId=X from "View full listing →" link in dashboard
  const existingBookingId =
    typeof window !== "undefined"
      ? parseInt(
          new URLSearchParams(window.location.search).get("bookingId") ?? ""
        ) || null
      : null;

  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [checkInDate, setCheckInDate] = useState("");
  const [checkOutDate, setCheckOutDate] = useState("");
  const [preferredCheckInTime, setPreferredCheckInTime] = useState("Flexible");
  const [guests, setGuests] = useState(1);
  const [specialRequests, setSpecialRequests] = useState("");
  const [showReport, setShowReport] = useState(false);
  const [bookingDraftReady, setBookingDraftReady] = useState(false);

  useEffect(() => {
    if (!stayId || existingBookingId || posPicking) return setBookingDraftReady(true);
    try {
      const saved = JSON.parse(localStorage.getItem(`affix-stay-booking-draft-${stayId}`) || "null");
      if (saved) {
        setCheckInDate(saved.checkInDate ?? ""); setCheckOutDate(saved.checkOutDate ?? "");
        setPreferredCheckInTime(saved.preferredCheckInTime ?? "Flexible"); setGuests(saved.guests ?? 1);
        setSpecialRequests(saved.specialRequests ?? "");
        toast.info("Your unfinished booking was restored.");
      }
    } catch { localStorage.removeItem(`affix-stay-booking-draft-${stayId}`); }
    setBookingDraftReady(true);
  }, [stayId, existingBookingId, posPicking]);

  useEffect(() => {
    if (!bookingDraftReady || !stayId || existingBookingId || posPicking) return;
    const timer = window.setTimeout(() => {
      const key = `affix-stay-booking-draft-${stayId}`;
      if (checkInDate || checkOutDate || specialRequests) localStorage.setItem(key, JSON.stringify({ checkInDate, checkOutDate, preferredCheckInTime, guests, specialRequests }));
      else localStorage.removeItem(key);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [bookingDraftReady, stayId, existingBookingId, posPicking, checkInDate, checkOutDate, preferredCheckInTime, guests, specialRequests]);

  const { data: stay, isLoading } = trpc.stays.getById.useQuery(
    { id: stayId! },
    { enabled: !!stayId }
  );

  const stayPhotos = stay
    ? Array.isArray((stay as any).photos)
      ? ((stay as any).photos as string[])
      : []
    : [];
  useSeo({
    title: stay
      ? `${(stay as any).title} — Stay in ${(stay as any).location}`
      : "Furnished Stay",
    description: stay
      ? `Book ${(stay as any).title} in ${(stay as any).location}. From ${ksh((stay as any).pricePerNight)} per night. ${((stay as any).description ?? "").slice(0, 120)}`
      : undefined,
    keywords: stay
      ? `${(stay as any).title}, stay ${(stay as any).location}, furnished apartment ${(stay as any).location} Kenya, holiday home ${(stay as any).location}`
      : undefined,
    image: stayPhotos[0] ? imgProxy(stayPhotos[0]) : undefined,
    path: `/stays/${stayId}`,
    type: "website",
    schema: stay
      ? {
          "@context": "https://schema.org",
          "@type": "LodgingBusiness",
          name: (stay as any).title,
          description: (stay as any).description ?? "",
          image: stayPhotos[0] ? imgProxy(stayPhotos[0]) : undefined,
          url: `https://affixworld.com/stays/${stayId}`,
          priceRange: `KSh ${(stay as any).pricePerNight} per night`,
          address: {
            "@type": "PostalAddress",
            addressLocality: (stay as any).location,
            addressCountry: "KE",
          },
        }
      : null,
  });

  const { data: me } = trpc.auth.me.useQuery();

  const { data: existingBooking } = trpc.bookings.getById.useQuery(
    { id: existingBookingId! },
    { enabled: !!existingBookingId }
  );

  const [paymentFields, setPaymentFields] = useState<PesapalFields | null>(
    null
  );
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const initiatePayment = trpc.payments.initiateBookingPayment.useMutation({
    onSuccess: fields => {
      setPaymentFields(fields);
      setPaymentError(null);
    },
    onError: e => {
      const msg = e.message ?? "Could not initiate payment";
      setPaymentError(msg);
      toast.error(msg);
    },
  });

  const bookMutation = trpc.bookings.createStayRequest.useMutation({
    onSuccess: data => {
      if (stayId) localStorage.removeItem(`affix-stay-booking-draft-${stayId}`);
      toast.success(
        `Booking request sent! Booking #${data.bookingId} — you'll be notified when the host approves.`
      );
      setCheckInDate("");
      setCheckOutDate("");
      setGuests(1);
      setSpecialRequests("");
      setPreferredCheckInTime("Flexible");
    },
    onError: err =>
      toast.error(err.message ?? "Failed to send booking request"),
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <AffixLoader label="Loading stay details…" />
      </div>
    );
  }

  if (!stay) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-display font-semibold mb-2">
            Stay not found
          </h2>
          <p className="text-muted-foreground mb-6">
            The stay you're looking for doesn't exist.
          </p>
          <a href="/stays">
            <Button>Back to Stays</Button>
          </a>
        </div>
      </div>
    );
  }

  const photos = Array.isArray(stay.photos) ? (stay.photos as string[]) : [];
  const currentPhoto = photos[currentImageIndex] ?? "";
  const price = parseFloat(String(stay.pricePerNight));

  const nights =
    checkInDate && checkOutDate
      ? Math.max(
          0,
          Math.round(
            (new Date(checkOutDate).getTime() -
              new Date(checkInDate).getTime()) /
              86400000
          )
        )
      : 0;
  const basePrice = price * nights;
  const minimumDays = stay.minimumBookingDays ?? 1;
  const discountPercent = durationDiscount(
    nights,
    stay.weeklyDiscountPercent,
    stay.monthlyDiscountPercent
  );
  const totalPrice = discountedTotal(price, nights, discountPercent);
  const today = new Date().toISOString().split("T")[0];

  const handleBook = () => {
    if (!me) {
      toast.error("Please sign in to book");
      return;
    }
    if (!checkInDate || !checkOutDate) {
      toast.error("Please select check-in and check-out dates");
      return;
    }
    if (nights <= 0) {
      toast.error("Check-out must be after check-in");
      return;
    }
    if (nights < minimumDays) {
      toast.error(`Minimum booking: ${minimumDays} nights.`);
      return;
    }
    if (guests > (stay.maxGuests ?? 99)) {
      toast.error(`Max ${stay.maxGuests} guests allowed`);
      return;
    }
    const notes = [
      preferredCheckInTime !== "Flexible"
        ? `Preferred check-in time: ${preferredCheckInTime}`
        : "",
      specialRequests,
    ]
      .filter(Boolean)
      .join("\n");
    bookMutation.mutate({
      stayId: stayId!,
      startDate: checkInDate,
      endDate: checkOutDate,
      numberOfGuests: guests,
      clientNotes: notes || undefined,
    });
  };

  if (paymentFields) return <PesapalCheckout fields={paymentFields} />;

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      {showReport && stayId && (
        <ReportModal stayId={stayId} onClose={() => setShowReport(false)} />
      )}

      <PremiumHeader />

      {/* Breadcrumb / back strip */}
      <div className="border-b bg-background">
        <div className="container flex items-center justify-between h-12">
          <a
            href="/stays"
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Stays</span>
          </a>
          <div className="flex items-center gap-1">
            <button
              className="p-2 hover:bg-muted rounded-lg transition-colors"
              title="Save"
            >
              <Heart className="w-4 h-4" />
            </button>
            <button
              className="p-2 hover:bg-muted rounded-lg transition-colors"
              title="Share"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowReport(true)}
              className="p-2 hover:bg-red-50 text-muted-foreground hover:text-red-600 rounded-lg transition-colors"
              title="Report"
            >
              <Flag className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="container py-6 md:py-8">
        <div className="grid lg:grid-cols-3 gap-6 lg:gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2 min-w-0">
            {/* Photo Gallery */}
            <div className="mb-8">
              <div className="relative bg-muted rounded-2xl overflow-hidden mb-3 aspect-[4/3]">
                {currentPhoto ? (
                  <img
                    src={imgProxy(currentPhoto)}
                    alt={stay.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <span className="text-6xl">🏠</span>
                  </div>
                )}
                {photos.length > 1 && (
                  <>
                    <button
                      onClick={() =>
                        setCurrentImageIndex(p =>
                          p === 0 ? photos.length - 1 : p - 1
                        )
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white rounded-full p-2 shadow transition-all"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() =>
                        setCurrentImageIndex(p => (p + 1) % photos.length)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white rounded-full p-2 shadow transition-all"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-black/50 text-white px-3 py-1 rounded-full text-sm font-medium">
                      {currentImageIndex + 1} / {photos.length}
                    </div>
                  </>
                )}
              </div>
              {photos.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-2">
                  {photos.map((photo, idx) => (
                    <button
                      key={idx}
                      onClick={() => setCurrentImageIndex(idx)}
                      className={`flex-shrink-0 rounded-lg overflow-hidden border-2 transition-colors ${idx === currentImageIndex ? "border-accent" : "border-border"}`}
                      style={{ width: 80, aspectRatio: "4/3" }}
                    >
                      <img
                        src={imgProxy(photo)}
                        alt={`${stay.title} ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Details */}
            <div className="mb-8">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-6">
                <div className="min-w-0">
                  <h1 className="text-2xl md:text-4xl font-display font-bold mb-2 break-words">
                    {stay.title}
                  </h1>
                  <div className="flex flex-wrap items-center gap-3 text-muted-foreground text-sm">
                    <div className="flex items-center gap-1">
                      <MapPin className="w-4 h-4 flex-shrink-0" />
                      <span>{stay.location}</span>
                    </div>
                  </div>
                </div>
                <div className="sm:text-right flex-shrink-0">
                  {(stay as any).compareAtPrice && (
                    <div className="flex items-center sm:justify-end gap-2 mb-1 flex-wrap">
                      <span className="line-through text-muted-foreground text-sm">
                        {ksh((stay as any).compareAtPrice)}
                      </span>
                      <span className="bg-red-500 text-white text-xs px-2 py-0.5 rounded-full font-bold">
                        {discountPct(
                          stay.pricePerNight,
                          (stay as any).compareAtPrice
                        )}
                        % OFF
                      </span>
                    </div>
                  )}
                  <div className="text-2xl md:text-3xl font-display font-bold">
                    {ksh(stay.pricePerNight)}
                  </div>
                  <div className="text-sm text-muted-foreground">per night</div>
                </div>
              </div>

              {/* Key Features */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                <Card className="p-4 text-center">
                  <Users className="w-6 h-6 mx-auto mb-2 text-accent" />
                  <div className="text-sm font-semibold">{stay.maxGuests}</div>
                  <div className="text-xs text-muted-foreground">Guests</div>
                </Card>
                {stay.bedrooms != null && (
                  <Card className="p-4 text-center">
                    <Bed className="w-6 h-6 mx-auto mb-2 text-accent" />
                    <div className="text-sm font-semibold">
                      {stay.bedrooms === 0 ? "Studio" : stay.bedrooms}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {stay.bedrooms === 0
                        ? "Layout"
                        : stay.bedrooms === 1
                          ? "Bedroom"
                          : "Bedrooms"}
                    </div>
                  </Card>
                )}
                {stay.bathrooms != null && (
                  <Card className="p-4 text-center">
                    <Bath className="w-6 h-6 mx-auto mb-2 text-accent" />
                    <div className="text-sm font-semibold">
                      {stay.bathrooms}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {stay.bathrooms === 1 ? "Bathroom" : "Bathrooms"}
                    </div>
                  </Card>
                )}
                <Card className="p-4 text-center">
                  <Wifi className="w-6 h-6 mx-auto mb-2 text-accent" />
                  <div className="text-sm font-semibold">WiFi</div>
                  <div className="text-xs text-muted-foreground">Included</div>
                </Card>
              </div>

              {/* Description */}
              <div className="mb-8">
                <h2 className="text-2xl font-display font-semibold mb-4">
                  About this stay
                </h2>
                <p className="text-muted-foreground leading-relaxed mb-6">
                  {stay.description}
                </p>
                <h3 className="text-xl font-display font-semibold mb-4">
                  Amenities
                </h3>
                <div className="grid md:grid-cols-2 gap-3">
                  {Array.isArray(stay.amenities) &&
                    (stay.amenities as string[]).map((amenity, idx) => (
                      <div key={idx} className="flex items-center gap-3">
                        <div className="w-2 h-2 rounded-full bg-accent" />
                        <span className="text-muted-foreground">{amenity}</span>
                      </div>
                    ))}
                </div>
              </div>

              {stay.houseRules && (
                <div>
                  <h3 className="text-xl font-display font-semibold mb-4">
                    House Rules
                  </h3>
                  <p className="text-muted-foreground">{stay.houseRules}</p>
                </div>
              )}
            </div>

            {/* Safety notice (below listing details) */}
            <SafetyBanner />

            {/* Report link */}
            <button
              onClick={() => setShowReport(true)}
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-red-600 transition-colors mb-8"
            >
              <AlertTriangle className="w-4 h-4" />
              Report this listing
            </button>
          </div>

          {/* Booking Sidebar */}
          <div className="lg:col-span-1 min-w-0">
            {posPicking ? (
              <Card className="card-premium p-4 md:p-6 lg:sticky lg:top-24">
                <h3 className="text-lg md:text-xl font-display font-semibold mb-1.5">
                  Add Listing
                </h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Picking this listing for an offline booking recorded in the
                  admin POS.
                </p>
                <Button
                  onClick={handleAddListing}
                  className="w-full bg-accent hover:bg-accent/90 text-white"
                  size="lg"
                >
                  Add Listing
                </Button>
              </Card>
            ) : existingBooking ? (
              <Card className="card-premium p-4 md:p-6 lg:sticky lg:top-24">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-display font-semibold">
                    Your Booking
                  </h3>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                      existingBooking.status === "awaiting_payment"
                        ? "bg-blue-100 text-blue-700"
                        : existingBooking.status === "confirmed"
                          ? "bg-green-100 text-green-700"
                          : existingBooking.status === "pending_host_approval"
                            ? "bg-yellow-100 text-yellow-700"
                            : existingBooking.status === "checked_in"
                              ? "bg-purple-100 text-purple-700"
                              : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {(existingBooking.status ?? "").replace(/_/g, " ")}
                  </span>
                </div>
                <div className="space-y-2 text-sm mb-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-muted/40 rounded-lg p-3">
                      <p className="text-xs text-muted-foreground mb-0.5">
                        Check-in
                      </p>
                      <p className="font-semibold">
                        {new Date(
                          existingBooking.startDate!
                        ).toLocaleDateString("en-KE", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                    <div className="bg-muted/40 rounded-lg p-3">
                      <p className="text-xs text-muted-foreground mb-0.5">
                        Check-out
                      </p>
                      <p className="font-semibold">
                        {new Date(existingBooking.endDate!).toLocaleDateString(
                          "en-KE",
                          { day: "numeric", month: "short", year: "numeric" }
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="border-t pt-2 space-y-1">
                    <div className="flex justify-between font-bold text-base border-t pt-1">
                      <span>Total</span>
                      <span>
                        {ksh(parseFloat(String(existingBooking.totalPrice)))}
                      </span>
                    </div>
                  </div>
                </div>
                {existingBooking.status === "awaiting_payment" && (
                  <div className="space-y-2">
                    {paymentError && (
                      <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700">
                        <p className="font-semibold mb-1">Payment failed:</p>
                        <p>{paymentError}</p>
                      </div>
                    )}
                    <button
                      onClick={() =>
                        initiatePayment.mutate({
                          bookingId: existingBooking.id,
                        })
                      }
                      disabled={initiatePayment.isPending}
                      className="block w-full text-center bg-accent text-white font-bold py-3.5 rounded-xl hover:bg-accent/90 transition-colors text-sm disabled:opacity-60 shadow-md"
                    >
                      {initiatePayment.isPending
                        ? "Loading payment…"
                        : "💳 Pay Now"}
                    </button>
                  </div>
                )}
                {existingBooking.status === "pending_host_approval" && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 text-xs text-yellow-800">
                    <p className="font-semibold mb-0.5">
                      Waiting for host approval
                    </p>
                    <p>
                      You'll receive an email once the host responds to your
                      request.
                    </p>
                  </div>
                )}
                {existingBooking.status === "confirmed" && (
                  <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-xs text-green-800">
                    <p className="font-semibold mb-0.5">✓ Booking confirmed</p>
                    <p>
                      Payment is held securely in escrow until you confirm
                      check-in.
                    </p>
                  </div>
                )}
                <a
                  href="/dashboard"
                  className="block mt-3 text-center text-xs text-accent hover:underline font-medium"
                >
                  View in My Dashboard →
                </a>
              </Card>
            ) : (
              <Card className="card-premium p-4 md:p-6 lg:sticky lg:top-24">
                <h3 className="text-lg md:text-xl font-display font-semibold mb-1.5">
                  Request to Book
                </h3>
                <p className="text-sm text-muted-foreground mb-4 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                  Protected by Affix · Never pay outside this platform
                </p>

                <div className="space-y-3 mb-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <Label className="text-sm font-semibold mb-1 block">
                        Check-in
                      </Label>
                      <div className="relative">
                        <input
                          type="date"
                          min={today}
                          value={checkInDate}
                          onChange={e => setCheckInDate(e.target.value)}
                          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm h-10 appearance-none focus:outline-none focus:ring-2 focus:ring-accent/50"
                          style={{ colorScheme: "light" }}
                        />
                        {!checkInDate && (
                          <span className="pointer-events-none absolute inset-0 flex items-center px-3 text-muted-foreground text-sm">
                            dd/mm/yyyy
                          </span>
                        )}
                      </div>
                    </div>
                    <div>
                      <Label className="text-sm font-semibold mb-1 block">
                        Check-out
                      </Label>
                      <div className="relative">
                        <input
                          type="date"
                          min={earliestEndDate(
                            checkInDate || today,
                            minimumDays
                          )}
                          value={checkOutDate}
                          onChange={e => setCheckOutDate(e.target.value)}
                          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm h-10 appearance-none focus:outline-none focus:ring-2 focus:ring-accent/50"
                          style={{ colorScheme: "light" }}
                        />
                        {!checkOutDate && (
                          <span className="pointer-events-none absolute inset-0 flex items-center px-3 text-muted-foreground text-sm">
                            dd/mm/yyyy
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div>
                    <Label className="text-sm font-semibold mb-1 block">
                      Preferred Check-in Time
                    </Label>
                    <select
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm h-9"
                      value={preferredCheckInTime}
                      onChange={e => setPreferredCheckInTime(e.target.value)}
                    >
                      {CHECK_IN_TIMES.map(t => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-sm font-semibold mb-1 block">
                      Guests
                    </Label>
                    <Input
                      type="number"
                      min="1"
                      max={stay.maxGuests}
                      value={guests}
                      onChange={e => setGuests(parseInt(e.target.value))}
                      className="w-full text-sm h-9"
                    />
                  </div>
                  <div>
                    <Label className="text-sm font-semibold mb-1 block">
                      Special Requests{" "}
                      <span className="font-normal text-muted-foreground">
                        (optional)
                      </span>
                    </Label>
                    <Textarea
                      placeholder="Let the host know about any special needs..."
                      value={specialRequests}
                      onChange={e => setSpecialRequests(e.target.value)}
                      className="w-full min-h-[72px] text-sm"
                    />
                  </div>
                </div>

                <p className="text-sm text-muted-foreground mb-2">
                  Minimum booking: {minimumDays} night
                  {minimumDays !== 1 ? "s" : ""}
                </p>
                {nights > 0 && nights < minimumDays && (
                  <p role="alert" className="text-sm text-amber-700 mb-2">
                    Choose at least {minimumDays} nights.
                  </p>
                )}
                {discountPercent > 0 && (
                  <p className="text-sm text-green-700 mb-2">
                    {discountPercent}% {nights >= 28 ? "monthly" : "weekly"}{" "}
                    discount applied
                  </p>
                )}
                {/* Price Breakdown */}
                <div className="border-t pt-3 mb-4 space-y-1.5 text-sm">
                  {nights > 0 ? (
                    <>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          {ksh(price)} × {nights} night{nights !== 1 ? "s" : ""}
                        </span>
                        <span>{ksh(basePrice)}</span>
                      </div>
                      <div className="border-t pt-2 flex justify-between font-semibold">
                        <span>Total</span>
                        <span>{ksh(totalPrice)}</span>
                      </div>
                    </>
                  ) : (
                    <p className="text-muted-foreground text-sm text-center py-1">
                      Select dates to see your total price
                    </p>
                  )}
                </div>

                <Button
                  className="w-full bg-accent hover:bg-accent/90 text-white"
                  disabled={bookMutation.isPending || nights < minimumDays}
                  onClick={handleBook}
                >
                  {bookMutation.isPending
                    ? "Sending request…"
                    : nights > 0
                      ? `Book ${nights} Night${nights !== 1 ? "s" : ""} — ${ksh(totalPrice)}`
                      : "Select Dates to Book"}
                </Button>

                <p className="text-xs text-center text-muted-foreground mt-3 leading-relaxed">
                  You won't be charged yet. The host must approve your request
                  within 24 hours. Payment and contact details are only
                  exchanged after approval.
                </p>

                <div className="mt-3 bg-green-50 border border-green-200 rounded-xl p-3 space-y-1">
                  <p className="text-xs font-semibold text-green-800">
                    Your booking is protected by Affix and payments are
                    protected by escrow.
                  </p>
                  <p className="text-xs text-green-700">
                    🔒 Never pay outside the Affix platform
                  </p>
                  <p className="text-xs text-green-700">
                    🚫 Bookings made outside Affix are not protected
                  </p>
                  <p className="text-xs text-green-700">
                    ⚠️ Affix cannot guarantee stays booked externally
                  </p>
                  <p className="text-xs text-green-700">
                    📵 Host contact details are only shared after payment is
                    completed
                  </p>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>

      {/* Sticky mobile Pay Now — visible only when awaiting payment */}
      {existingBooking?.status === "awaiting_payment" && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-background border-t border-border p-4 shadow-2xl">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div>
              <p className="text-sm font-semibold">Your Stay Booking</p>
              <p className="text-xs text-muted-foreground">
                Total: {ksh(parseFloat(String(existingBooking.totalPrice)))}
              </p>
            </div>
            <button
              onClick={() =>
                initiatePayment.mutate({ bookingId: existingBooking.id })
              }
              disabled={initiatePayment.isPending}
              className="bg-accent text-white font-bold px-6 py-3 rounded-xl hover:bg-accent/90 active:scale-95 transition-all disabled:opacity-60 text-sm"
            >
              {initiatePayment.isPending ? "Loading…" : "💳 Pay Now"}
            </button>
          </div>
          {paymentError && (
            <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">
              {paymentError}
            </p>
          )}
        </div>
      )}
      {existingBooking?.status === "awaiting_payment" && (
        <div className="lg:hidden h-24" />
      )}
    </div>
  );
}
