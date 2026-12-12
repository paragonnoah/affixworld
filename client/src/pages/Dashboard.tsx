import { useState, useEffect } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLocation } from "wouter";
import {
  Home,
  Car,
  ShoppingBag,
  Settings,
  Calendar,
  LogOut,
  MapPin,
  Clock,
  X,
  ArrowRight,
  Check,
  AlertCircle,
  Star,
  Package,
  ShieldAlert,
  Zap,
  Bell,
  TrendingUp,
  Wallet,
  Users,
  Gift,
  ChevronRight,
  MessageCircle,
  Sparkles,
  Menu,
  LayoutDashboard,
  CalendarCheck,
  Store,
  Shield,
  ShoppingCart,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { BookingsListSkeleton } from "@/components/SkeletonLoaders";
import AffixMatchBanner from "@/components/AffixMatchBanner";
import { getLoginUrl } from "@/const";
import { ksh, imgProxy } from "@/lib/currency";
import {
  PesapalCheckout,
  type PesapalFields,
} from "@/components/PesapalCheckout";
import AffixLogoMark from "@/components/AffixLogoMark";

const STATUS_COLOR: Record<string, string> = {
  pending_host_approval: "bg-yellow-100 text-yellow-700",
  awaiting_payment: "bg-blue-100 text-blue-700",
  confirmed: "bg-green-100 text-green-700",
  host_declined: "bg-red-100 text-red-700",
  cancelled: "bg-gray-100 text-gray-500",
  completed: "bg-purple-100 text-purple-700",
};

function BookingCard({
  booking,
  icon,
  label,
  sublabel,
  dateLabel1,
  dateLabel2,
  onCancel,
  onPay,
  onConfirmCheckin,
  onRaiseDispute,
  isPaying,
  isConfirming,
}: {
  booking: {
    id: number;
    status?: string | null;
    startDate: string;
    endDate: string;
    totalPrice?: number | string | null;
    checkedInAt?: string | null;
    basePrice?: number | string | null;
    clientFee?: number | string | null;
    hostFee?: number | string | null;
    stayId?: number | null;
    rideId?: number | null;
    type?: string | null;
    listingTitle?: string | null;
    listingPhotos?: string[];
    listingDescription?: string | null;
    listingAmenities?: string[];
  };
  icon: React.ReactNode;
  label: string;
  sublabel: string;
  dateLabel1: string;
  dateLabel2: string;
  onCancel: () => void;
  onPay: () => void;
  onConfirmCheckin: () => void;
  onRaiseDispute: () => void;
  isPaying: boolean;
  isConfirming: boolean;
}) {
  const status = booking.status ?? "pending_host_approval";
  const awaitingPayment = status === "awaiting_payment";
  const isCheckedIn = status === "checked_in";
  const isConfirmed = status === "confirmed";

  const [disputeMsLeft, setDisputeMsLeft] = useState<number | null>(null);
  const [showListingPreview, setShowListingPreview] = useState(false);
  const [previewPhotoIdx, setPreviewPhotoIdx] = useState(0);
  useEffect(() => {
    if (!isCheckedIn || !booking.checkedInAt) {
      setDisputeMsLeft(null);
      return;
    }
    const update = () => {
      const elapsed = Date.now() - new Date(booking.checkedInAt!).getTime();
      const left = 30 * 60 * 1000 - elapsed;
      setDisputeMsLeft(left > 0 ? left : 0);
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [isCheckedIn, booking.checkedInAt]);

  const formatMs = (ms: number) => {
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  const basePrice = parseFloat(
    String(booking.basePrice ?? booking.totalPrice ?? "0")
  );

  return (
    <Card
      id={`booking-${booking.id}`}
      className={`p-6 hover:shadow-lg transition-shadow scroll-mt-24 ${awaitingPayment ? "border-blue-300 bg-blue-50/20" : isConfirmed ? "border-green-300 bg-green-50/10" : isCheckedIn ? "border-purple-300 bg-purple-50/10" : "border-border"}`}
    >
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-accent/10 rounded-lg flex items-center justify-center">
            {icon}
          </div>
          <div>
            <h3 className="font-semibold text-foreground">{label}</h3>
            <p className="text-sm text-muted-foreground">{sublabel}</p>
          </div>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${STATUS_COLOR[status] ?? "bg-gray-100 text-gray-600"}`}
        >
          {status.replace(/_/g, " ")}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-4 mb-4 pb-4 border-b border-border">
        <div>
          <p className="text-xs text-muted-foreground mb-1">{dateLabel1}</p>
          <p className="font-semibold text-sm">
            {new Date(booking.startDate).toLocaleDateString("en-KE", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground mb-1">{dateLabel2}</p>
          <p className="font-semibold text-sm">
            {new Date(booking.endDate).toLocaleDateString("en-KE", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </p>
        </div>
      </div>
      {/* Listing preview (expandable) */}
      {(booking.listingPhotos?.length ||
        booking.listingDescription ||
        booking.listingAmenities?.length) && (
        <div className="mb-3">
          <button
            type="button"
            onClick={() => {
              setShowListingPreview(v => !v);
              setPreviewPhotoIdx(0);
            }}
            className="text-xs text-accent font-semibold hover:underline flex items-center gap-1"
          >
            {showListingPreview ? "▲ Hide" : "▼ View"} Property Details
          </button>
          {showListingPreview && (
            <div className="mt-2 rounded-xl overflow-hidden border border-border bg-muted/30">
              {/* Photo gallery */}
              {(booking.listingPhotos?.length ?? 0) > 0 && (
                <div className="relative h-44 bg-muted">
                  <img
                    src={imgProxy(booking.listingPhotos![previewPhotoIdx])}
                    alt={booking.listingTitle ?? "Property"}
                    className="w-full h-full object-cover"
                  />
                  {(booking.listingPhotos?.length ?? 0) > 1 && (
                    <>
                      <button
                        onClick={() =>
                          setPreviewPhotoIdx(i =>
                            i === 0 ? booking.listingPhotos!.length - 1 : i - 1
                          )
                        }
                        className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 text-white rounded-full w-7 h-7 flex items-center justify-center text-xs"
                      >
                        ‹
                      </button>
                      <button
                        onClick={() =>
                          setPreviewPhotoIdx(
                            i => (i + 1) % booking.listingPhotos!.length
                          )
                        }
                        className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 text-white rounded-full w-7 h-7 flex items-center justify-center text-xs"
                      >
                        ›
                      </button>
                      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-black/50 text-white px-2 py-0.5 rounded-full text-xs">
                        {previewPhotoIdx + 1}/{booking.listingPhotos!.length}
                      </div>
                    </>
                  )}
                </div>
              )}
              <div className="p-3 space-y-2">
                {booking.listingTitle && (
                  <p className="font-semibold text-sm">
                    {booking.listingTitle}
                  </p>
                )}
                {booking.listingDescription && (
                  <p className="text-xs text-muted-foreground line-clamp-3">
                    {booking.listingDescription}
                  </p>
                )}
                {(booking.listingAmenities?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {booking.listingAmenities!.slice(0, 10).map(a => (
                      <span
                        key={a}
                        className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full"
                      >
                        {a}
                      </span>
                    ))}
                    {(booking.listingAmenities?.length ?? 0) > 10 && (
                      <span className="text-xs text-muted-foreground">
                        +{booking.listingAmenities!.length - 10} more
                      </span>
                    )}
                  </div>
                )}
                {(booking.stayId || booking.rideId) && (
                  <a
                    href={
                      booking.stayId
                        ? `/stays/${booking.stayId}?bookingId=${booking.id}`
                        : `/rides/${booking.rideId}?bookingId=${booking.id}`
                    }
                    className="text-xs text-accent font-semibold hover:underline block pt-1"
                  >
                    View full listing →
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      )}
      <div className="mb-4 text-sm space-y-0.5">
        <div className="flex justify-between font-bold text-base border-t pt-1 mt-1">
          <span>Total</span>
          <span>{booking.totalPrice ? ksh(booking.totalPrice) : "—"}</span>
        </div>
      </div>
      {isConfirmed && (
        <div className="mb-3 p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-800">
          <p className="font-semibold mb-1">
            ✓ Booking confirmed & payment held in escrow
          </p>
          <p className="text-xs">
            Once you arrive and check in, tap "Confirm Check-in" to release
            payment to the host. You'll have 30 minutes to raise a dispute if
            anything is wrong.
          </p>
        </div>
      )}
      {isCheckedIn && disputeMsLeft !== null && disputeMsLeft > 0 && (
        <div className="mb-3 p-3 bg-purple-50 border border-purple-200 rounded-lg text-sm text-purple-800">
          <p className="font-semibold">
            ⏱ Dispute window: {formatMs(disputeMsLeft)} remaining
          </p>
          <p className="text-xs mt-0.5">
            If anything is misrepresented, raise a dispute before the timer
            expires.
          </p>
        </div>
      )}
      {isCheckedIn && disputeMsLeft === 0 && (
        <div className="mb-3 p-3 bg-muted rounded-lg text-sm text-muted-foreground">
          <p>Check-in confirmed. Payment is being released to the host.</p>
        </div>
      )}
      <div className="flex items-center gap-2 flex-wrap">
        {awaitingPayment && (
          <Button
            size="sm"
            className="bg-accent text-white hover:bg-accent/90 gap-1.5"
            onClick={onPay}
            disabled={isPaying}
          >
            {isPaying ? "Loading…" : "💳 Pay Now"}
          </Button>
        )}
        {isConfirmed && (
          <Button
            size="sm"
            className="bg-green-600 text-white hover:bg-green-700"
            onClick={onConfirmCheckin}
            disabled={isConfirming}
          >
            <Check className="w-4 h-4 mr-1" />
            {isConfirming ? "Confirming..." : "Confirm Check-in"}
          </Button>
        )}
        {(isConfirmed || status === "checked_in" || status === "completed") && (
          <a href={`/bookings/${booking.id}/messages`}>
            <Button size="sm" variant="outline" className="gap-1.5">
              <MessageCircle className="w-4 h-4" />
              Chat
            </Button>
          </a>
        )}
        {isCheckedIn && disputeMsLeft !== null && disputeMsLeft > 0 && (
          <Button
            size="sm"
            variant="outline"
            className="text-red-600 border-red-200 hover:bg-red-50"
            onClick={onRaiseDispute}
          >
            <ShieldAlert className="w-4 h-4 mr-1" />
            Raise Dispute
          </Button>
        )}
        {status !== "confirmed" &&
          status !== "checked_in" &&
          status !== "completed" &&
          status !== "cancelled" && (
            <Button
              variant="outline"
              size="sm"
              onClick={onCancel}
              className="border-red-200 text-red-600 hover:bg-red-50"
            >
              Cancel
            </Button>
          )}
      </div>
    </Card>
  );
}

function EmptyState({
  icon,
  title,
  description,
  actions,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  actions: React.ReactNode;
}) {
  return (
    <Card className="p-12 text-center border-dashed">
      <div className="w-14 h-14 rounded-full bg-muted mx-auto mb-4 flex items-center justify-center opacity-50">
        {icon}
      </div>
      <p className="text-muted-foreground font-medium mb-2">{title}</p>
      <p className="text-sm text-muted-foreground mb-6">{description}</p>
      <div className="flex gap-3 justify-center flex-wrap">{actions}</div>
    </Card>
  );
}

function ReferralBanner() {
  const [, setLocation] = useLocation();
  const { data: stats } = trpc.referral.getMyStats.useQuery();
  return (
    <Card
      className="p-4 cursor-pointer hover:border-accent/40 transition-all bg-gradient-to-r from-accent/5 to-transparent border-accent/20"
      onClick={() => setLocation("/referrals")}
    >
      <div className="flex items-center gap-4">
        <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center flex-shrink-0">
          <Gift className="w-5 h-5 text-accent" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm">Referrals & Earnings</p>
          <p className="text-xs text-muted-foreground">
            {stats
              ? `${stats.totalReferrals} referrals · KSh ${(stats.balance ?? 0).toLocaleString()} balance`
              : "Earn commissions by inviting friends"}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {(stats?.balance ?? 0) > 0 && (
            <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
              KSh {(stats?.balance ?? 0).toLocaleString()}
            </span>
          )}
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </div>
      </div>
    </Card>
  );
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("tab") || "bookings";
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    if (tab) setActiveTab(tab);
  }, [location]);

  // Deep link from an email button — e.g. /dashboard?confirmCheckin=123 —
  // scrolls to that exact booking so the guest can tap Confirm Check-in.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("confirmCheckin") || params.get("bookingId");
    if (!id) return;
    setActiveTab("bookings");
    let attempts = 0;
    const tryScroll = () => {
      const el = document.getElementById(`booking-${id}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("ring-2", "ring-accent");
        setTimeout(() => el.classList.remove("ring-2", "ring-accent"), 4000);
      } else if (attempts++ < 20) {
        setTimeout(tryScroll, 250);
      }
    };
    tryScroll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [withdrawMethod, setWithdrawMethod] = useState<"mpesa" | "bank">(
    "mpesa"
  );
  const [mpesaPhone, setMpesaPhone] = useState("");
  const [bankDetails, setBankDetails] = useState({
    bankName: "",
    accountName: "",
    accountNumber: "",
  });
  const [refundAmount, setRefundAmount] = useState("");
  const [showAddCard, setShowAddCard] = useState(false);
  const [cardNickname, setCardNickname] = useState("");

  const utils = trpc.useUtils();

  const { data: allBookings = [], isLoading: bookingsLoading } =
    trpc.bookings.getClientBookings.useQuery();
  const { data: orders = [], isLoading: ordersLoading } =
    trpc.orders.getClientOrders.useQuery();
  const { data: matchRequests = [] } = trpc.affixMatch.getMyRequests.useQuery();
  const { data: savedCardsRaw = [], refetch: refetchCards } =
    trpc.cards.getCards.useQuery(undefined, {
      enabled: activeTab === "wallet",
    });
  const savedCards = savedCardsRaw as any[];

  const { data: flwKeyData } = trpc.cards.getFlwPublicKey.useQuery(undefined, {
    enabled: activeTab === "wallet",
  });
  const flwPublicKey = flwKeyData?.key ?? "";

  const saveFromFlutterwave = trpc.cards.saveFromFlutterwave.useMutation({
    onSuccess: () => {
      toast.success("Card saved successfully!");
      refetchCards();
      setShowAddCard(false);
      setCardNickname("");
    },
    onError: e => toast.error(e.message),
  });
  const setDefaultCard = trpc.cards.setDefault.useMutation({
    onSuccess: () => {
      toast.success("Default card updated");
      refetchCards();
    },
    onError: e => toast.error(e.message),
  });
  const removeCard = trpc.cards.removeCard.useMutation({
    onSuccess: () => {
      toast.success("Card removed");
      refetchCards();
    },
    onError: e => toast.error(e.message),
  });
  const activeMatchRequests = matchRequests.filter((r: any) =>
    ["open", "receiving_offers"].includes(r.status)
  );
  const newMatchOffers = matchRequests.reduce(
    (sum: number, r: any) =>
      sum +
      ((r.offerCount ?? 0) > 0 && r.status === "receiving_offers" ? 1 : 0),
    0
  );

  const stayBookings = allBookings.filter((b: any) => b.type === "stay");
  const rideBookings = allBookings.filter((b: any) => b.type === "ride");
  const cancelledBookings = allBookings.filter(
    (b: any) => b.status === "cancelled"
  );
  const paidBookings = allBookings.filter(
    (b: any) =>
      b.status !== "awaiting_payment" &&
      b.status !== "pending_host_approval" &&
      b.totalPrice
  );

  const [paymentFields, setPaymentFields] = useState<PesapalFields | null>(
    null
  );
  const initiateBookingPayment =
    trpc.payments.initiateBookingPayment.useMutation({
      onSuccess: fields => setPaymentFields(fields),
      onError: e => toast.error(e.message ?? "Could not initiate payment"),
    });

  const cancelBookingMutation = trpc.bookings.cancelBooking.useMutation({
    onSuccess: () => toast.success("Booking cancelled successfully"),
    onError: err => toast.error(err.message ?? "Failed to cancel booking"),
  });

  const [disputeBookingId, setDisputeBookingId] = useState<number | null>(null);
  const [disputeReason, setDisputeReason] = useState("");

  const confirmCheckin = trpc.bookings.confirmCheckin.useMutation({
    onSuccess: () => {
      toast.success(
        "Check-in confirmed! Payment releases to host in 30 minutes."
      );
      utils.bookings.getClientBookings.invalidate();
    },
    onError: e => toast.error(e.message),
  });

  const raiseDispute = trpc.bookings.raiseDispute.useMutation({
    onSuccess: () => {
      toast.success("Dispute raised. Our team will review within 24 hours.");
      setDisputeBookingId(null);
      setDisputeReason("");
      utils.bookings.getClientBookings.invalidate();
    },
    onError: e => toast.error(e.message),
  });

  const becomeHostMutation = trpc.user.becomeHost.useMutation({
    onSuccess: () => {
      toast.success("You're now a host! Taking you to your dashboard…");
      utils.auth.me.invalidate();
      setTimeout(() => setLocation("/host"), 1500);
    },
    onError: err => toast.error(err.message ?? "Failed to become a host"),
  });

  const handleCancelBooking = (bookingId: number) => {
    if (
      confirm(
        "Are you sure you want to cancel this booking? A refund will be processed."
      )
    ) {
      cancelBookingMutation.mutate({ bookingId });
    }
  };

  const handleRefundRequest = () => {
    if (!refundAmount || parseFloat(refundAmount) < 100) {
      toast.error("Enter a valid refund amount (min KSh 100)");
      return;
    }
    if (withdrawMethod === "mpesa" && !mpesaPhone) {
      toast.error("Enter your M-Pesa number");
      return;
    }
    if (
      withdrawMethod === "bank" &&
      (!bankDetails.bankName || !bankDetails.accountNumber)
    ) {
      toast.error("Enter your bank details");
      return;
    }
    toast.success(
      "Refund request submitted! Our team will process it within 24–48 hours."
    );
    setRefundAmount("");
    setMpesaPhone("");
    setBankDetails({ bankName: "", accountName: "", accountNumber: "" });
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center max-w-md p-8">
          <div className="w-16 h-16 bg-gradient-to-br from-accent to-accent/70 rounded-full mx-auto flex items-center justify-center mb-6">
            <Home className="w-8 h-8 text-white" />
          </div>
          <h2 className="text-2xl font-bold mb-2">Sign In to Continue</h2>
          <p className="text-muted-foreground mb-6">
            Access your bookings, orders, and account settings
          </p>
          <a href={getLoginUrl()}>
            <Button className="w-full bg-accent text-white hover:bg-accent/90">
              Sign In Now
            </Button>
          </a>
        </div>
      </div>
    );
  }

  const navItems = [
    {
      tab: "bookings",
      icon: <Calendar className="w-4 h-4" />,
      label: "My Bookings",
      badge: allBookings.filter((b: any) => b.status === "awaiting_payment")
        .length,
    },
    {
      tab: "stays",
      icon: <Home className="w-4 h-4" />,
      label: "My Stays",
      badge: stayBookings.length,
    },
    {
      tab: "rides",
      icon: <Car className="w-4 h-4" />,
      label: "My Rides",
      badge: rideBookings.length,
    },
    {
      tab: "orders",
      icon: <ShoppingBag className="w-4 h-4" />,
      label: "My Orders",
      badge: orders.length,
    },
    {
      tab: "match",
      icon: <Sparkles className="w-4 h-4" />,
      label: "Affix Match",
      badge: newMatchOffers,
    },
    {
      tab: "wallet",
      icon: <Wallet className="w-4 h-4" />,
      label: "Payments & Wallet",
    },
  ];

  return (
    <div className="min-h-screen bg-background flex">
      {/* Slide-in drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[100]">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="absolute right-0 top-0 h-full w-[300px] bg-background shadow-2xl flex flex-col overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b sticky top-0 bg-background z-10">
              <AffixLogoMark height={28} />
              <button
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 hover:bg-muted rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-4 py-3 border-b bg-muted/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center overflow-hidden flex-shrink-0">
                  {(user as any).profileImage ? (
                    <img
                      src={(user as any).profileImage}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-bold text-accent">
                      {(user.name ?? "U")[0].toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{user.name}</p>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-semibold capitalize ${user.role === "admin" ? "bg-red-100 text-red-700" : user.role === "host" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"}`}
                  >
                    {user.role}
                  </span>
                </div>
              </div>
            </div>
            <div className="px-4 pt-4 pb-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                Browse
              </p>
              {[
                {
                  href: "/stays",
                  icon: <Home className="w-4 h-4" />,
                  label: "Stays",
                },
                {
                  href: "/rides",
                  icon: <Car className="w-4 h-4" />,
                  label: "Rides",
                },
                {
                  href: "/match",
                  icon: <Sparkles className="w-4 h-4 text-accent" />,
                  label: "Affix Match",
                  accent: true,
                },
                {
                  href: "/apparel",
                  icon: <ShoppingBag className="w-4 h-4" />,
                  label: "Royale Wear",
                },
                {
                  href: "/cart",
                  icon: <ShoppingCart className="w-4 h-4" />,
                  label: "My Cart",
                },
              ].map(link => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setDrawerOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors mb-0.5 ${(link as any).accent ? "text-accent hover:bg-accent/10" : "text-foreground hover:bg-muted"}`}
                >
                  {link.icon}
                  <span className="flex-1">{link.label}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50" />
                </a>
              ))}
            </div>
            <div className="px-4 pt-2 pb-2 border-t">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2 mt-2">
                My Account
              </p>
              {[
                {
                  href: "/dashboard",
                  icon: <LayoutDashboard className="w-4 h-4" />,
                  label: "Dashboard",
                },
                {
                  href: "/dashboard?tab=bookings",
                  icon: <CalendarCheck className="w-4 h-4" />,
                  label: "My Bookings",
                },
                {
                  href: "/dashboard?tab=stays",
                  icon: <Home className="w-4 h-4" />,
                  label: "My Stays",
                },
                {
                  href: "/dashboard?tab=rides",
                  icon: <Car className="w-4 h-4" />,
                  label: "My Rides",
                },
                {
                  href: "/dashboard?tab=orders",
                  icon: <ShoppingBag className="w-4 h-4" />,
                  label: "My Orders",
                },
                {
                  href: "/dashboard?tab=match",
                  icon: <Sparkles className="w-4 h-4" />,
                  label: "Affix Match",
                },
                {
                  href: "/dashboard?tab=wallet",
                  icon: <Wallet className="w-4 h-4" />,
                  label: "Payments & Wallet",
                },
              ].map(link => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-muted transition-colors mb-0.5"
                >
                  {link.icon}
                  <span className="flex-1">{link.label}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50" />
                </a>
              ))}
            </div>
            {(user.role === "host" || user.role === "admin") && (
              <div className="px-4 pt-2 pb-2 border-t">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2 mt-2">
                  Host
                </p>
                <a
                  href="/host"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-muted transition-colors mb-0.5"
                >
                  <Store className="w-4 h-4 text-purple-600" />
                  <span className="flex-1">Host Dashboard</span>
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50" />
                </a>
                {user.role === "admin" && (
                  <a
                    href="/admin"
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-muted transition-colors mb-0.5"
                  >
                    <Shield className="w-4 h-4 text-red-600" />
                    <span className="flex-1">Admin Panel</span>
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50" />
                  </a>
                )}
              </div>
            )}
            <div className="px-4 pt-2 pb-4 border-t mt-auto">
              <a
                href="/settings"
                onClick={() => setDrawerOpen(false)}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-muted transition-colors mb-0.5"
              >
                <Settings className="w-4 h-4" />
                <span className="flex-1">Settings</span>
                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50" />
              </a>
              <button
                onClick={() => {
                  setDrawerOpen(false);
                  logout();
                  setLocation("/");
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dispute Modal */}
      {disputeBookingId !== null && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-600" />
                <h3 className="text-lg font-semibold">Raise a Dispute</h3>
              </div>
              <button
                onClick={() => {
                  setDisputeBookingId(null);
                  setDisputeReason("");
                }}
                className="p-1 hover:bg-muted rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-muted-foreground mb-4">
              Describe the issue clearly. Our team will review and respond
              within 24 hours.
            </p>
            <textarea
              className="w-full border rounded-lg px-3 py-2 text-sm min-h-[100px] bg-background resize-none"
              placeholder="e.g. The property was not as described — photos showed a pool but there is none..."
              value={disputeReason}
              onChange={e => setDisputeReason(e.target.value)}
            />
            <div className="flex gap-3 mt-4">
              <Button
                className="flex-1 bg-red-600 text-white hover:bg-red-700"
                onClick={() => {
                  if (disputeReason.length < 10) {
                    toast.error(
                      "Please describe the issue (min 10 characters)"
                    );
                    return;
                  }
                  raiseDispute.mutate({
                    bookingId: disputeBookingId,
                    reason: disputeReason,
                  });
                }}
                disabled={raiseDispute.isPending}
              >
                {raiseDispute.isPending ? "Submitting..." : "Submit Dispute"}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setDisputeBookingId(null);
                  setDisputeReason("");
                }}
              >
                Cancel
              </Button>
            </div>
          </Card>
        </div>
      )}

      {paymentFields && <PesapalCheckout fields={paymentFields} />}

      {/* Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 border-r bg-card sticky top-0 h-screen">
        <div className="p-6 border-b">
          <a href="/" className="flex flex-col items-start gap-0.5">
            <AffixLogoMark height={34} />
            <span
              className="text-[9px] font-bold tracking-[0.25em] uppercase ml-0.5"
              style={{ color: "#E8460A" }}
            >
              Stay · Ride · Wear
            </span>
          </a>
          <div className="mt-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-accent/10 flex items-center justify-center overflow-hidden">
              {(user as any).profileImage ? (
                <img
                  src={(user as any).profileImage}
                  alt=""
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-bold text-accent text-sm">
                  {(user.name ?? "U")[0].toUpperCase()}
                </span>
              )}
            </div>
            <div>
              <p className="font-semibold text-sm leading-tight">{user.name}</p>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-semibold capitalize ${
                  user.role === "admin"
                    ? "bg-red-100 text-red-700"
                    : user.role === "host"
                      ? "bg-purple-100 text-purple-700"
                      : "bg-blue-100 text-blue-700"
                }`}
              >
                {user.role}
              </span>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map(item => (
            <button
              key={item.tab}
              onClick={() => setActiveTab(item.tab)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === item.tab
                  ? "bg-accent text-white"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {item.icon}
              <span className="flex-1 text-left">{item.label}</span>
              {item.badge ? (
                <span
                  className={`text-xs px-1.5 py-0.5 rounded-full font-bold ${activeTab === item.tab ? "bg-white/20 text-white" : "bg-accent text-white"}`}
                >
                  {item.badge}
                </span>
              ) : null}
            </button>
          ))}

          {/* Role-based dashboard links */}
          {(user.role === "host" || user.role === "admin") && (
            <div className="pt-3 border-t border-border mt-3">
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold px-3 mb-2">
                My Dashboards
              </p>
              <a
                href="/host"
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-purple-700 bg-purple-50 hover:bg-purple-100 transition-colors mb-1"
              >
                <Home className="w-4 h-4" />
                <span className="flex-1 text-left">Host Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-60" />
              </a>
              {user.role === "admin" && (
                <a
                  href="/admin"
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-red-700 bg-red-50 hover:bg-red-100 transition-colors"
                >
                  <ShieldAlert className="w-4 h-4" />
                  <span className="flex-1 text-left">Admin Panel</span>
                  <ArrowRight className="w-3.5 h-3.5 opacity-60" />
                </a>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-border mt-3">
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold px-3 mb-2">
              Browse
            </p>
            {[
              {
                href: "/stays",
                icon: <Home className="w-4 h-4" />,
                label: "Stays",
              },
              {
                href: "/rides",
                icon: <Car className="w-4 h-4" />,
                label: "Rides",
              },
              {
                href: "/match",
                icon: <Sparkles className="w-4 h-4 text-accent" />,
                label: "Affix Match",
                accent: true,
              },
              {
                href: "/apparel",
                icon: <ShoppingBag className="w-4 h-4" />,
                label: "Royale Wear",
              },
            ].map(link => (
              <a
                key={link.href}
                href={link.href}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm hover:bg-muted transition-colors ${(link as any).accent ? "text-accent hover:text-accent" : "text-muted-foreground hover:text-foreground"}`}
              >
                {link.icon}
                <span>{link.label}</span>
              </a>
            ))}
          </div>

          {user.role === "user" && (
            <div className="pt-3">
              <button
                onClick={() => becomeHostMutation.mutate()}
                disabled={becomeHostMutation.isPending}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-accent hover:bg-accent/10 transition-colors border border-accent/30"
              >
                <Zap className="w-4 h-4" />
                <span>
                  {becomeHostMutation.isPending
                    ? "Processing..."
                    : "Become a Host"}
                </span>
              </button>
            </div>
          )}
        </nav>

        <div className="p-4 border-t space-y-1">
          <button
            onClick={() => setLocation("/settings")}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </button>
          <button
            onClick={() => {
              logout();
              setLocation("/");
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-destructive transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 min-w-0">
        {/* Mobile top bar */}
        <div className="lg:hidden border-b bg-card px-4 py-3 flex items-center justify-between">
          <a href="/">
            <AffixLogoMark height={28} />
          </a>
          <button
            onClick={() => setDrawerOpen(true)}
            className="p-2 hover:bg-muted rounded-lg transition-colors"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        {/* Mobile tabs */}
        <div className="lg:hidden flex overflow-x-auto gap-1 px-4 py-3 border-b bg-background">
          {navItems.map(item => (
            <button
              key={item.tab}
              onClick={() => setActiveTab(item.tab)}
              className={`flex-shrink-0 px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${activeTab === item.tab ? "bg-accent text-white" : "bg-muted text-muted-foreground"}`}
            >
              {item.label}
              {item.badge ? ` (${item.badge})` : ""}
            </button>
          ))}
          {(user.role === "host" || user.role === "admin") && (
            <a
              href="/host"
              className="flex-shrink-0 px-4 py-1.5 rounded-full text-sm font-medium bg-purple-100 text-purple-700"
            >
              Host Dashboard
            </a>
          )}
          {user.role === "admin" && (
            <a
              href="/admin"
              className="flex-shrink-0 px-4 py-1.5 rounded-full text-sm font-medium bg-red-100 text-red-700"
            >
              Admin Panel
            </a>
          )}
        </div>

        {/* Mobile browse quick-links */}
        <div className="lg:hidden flex items-center gap-2 px-4 py-2 border-b bg-muted/30 overflow-x-auto">
          <span className="text-xs text-muted-foreground flex-shrink-0 font-medium">
            Explore:
          </span>
          <a
            href="/stays"
            className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1 rounded-full bg-background border text-xs font-medium hover:border-accent hover:text-accent transition-colors"
          >
            <Home className="w-3.5 h-3.5" />
            Stays
          </a>
          <a
            href="/rides"
            className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1 rounded-full bg-background border text-xs font-medium hover:border-accent hover:text-accent transition-colors"
          >
            <Car className="w-3.5 h-3.5" />
            Rides
          </a>
          <a
            href="/match"
            className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1 rounded-full bg-background border border-accent/30 text-accent text-xs font-medium hover:border-accent transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Affix Match
          </a>
          <a
            href="/apparel"
            className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1 rounded-full bg-background border text-xs font-medium hover:border-accent hover:text-accent transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Royale Wear
          </a>
        </div>

        <div className="p-6 lg:p-8">
          {/* Special Request — top */}
          <AffixMatchBanner />

          {/* Stats row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            {[
              {
                label: "All Bookings",
                value: allBookings.length,
                icon: <Calendar className="w-5 h-5 text-accent" />,
                tab: "bookings",
              },
              {
                label: "My Stays",
                value: stayBookings.length,
                icon: <Home className="w-5 h-5 text-accent" />,
                tab: "stays",
              },
              {
                label: "My Rides",
                value: rideBookings.length,
                icon: <Car className="w-5 h-5 text-accent" />,
                tab: "rides",
              },
              {
                label: "My Orders",
                value: orders.length,
                icon: <ShoppingBag className="w-5 h-5 text-accent" />,
                tab: "orders",
              },
            ].map(s => (
              <Card
                key={s.label}
                className="p-4 cursor-pointer hover:shadow-md hover:border-accent/40 transition-all"
                onClick={() => setActiveTab(s.tab)}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">{s.label}</p>
                    <p className="text-2xl font-bold mt-1">{s.value}</p>
                  </div>
                  {s.icon}
                </div>
              </Card>
            ))}
          </div>

          {/* Affix Match quick card */}
          {activeMatchRequests.length > 0 && (
            <Card
              className="p-4 mb-4 border-accent/30 bg-gradient-to-r from-accent/5 to-transparent cursor-pointer hover:shadow-md transition-all"
              onClick={() => setActiveTab("match")}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-accent/10 rounded-lg flex items-center justify-center">
                    <Sparkles className="w-4 h-4 text-accent" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Affix Match</p>
                    <p className="text-sm font-semibold">
                      {activeMatchRequests.length} active request
                      {activeMatchRequests.length !== 1 ? "s" : ""}
                    </p>
                  </div>
                </div>
                {newMatchOffers > 0 && (
                  <span className="bg-accent text-white text-xs font-bold px-2 py-1 rounded-full">
                    {newMatchOffers} new offer{newMatchOffers !== 1 ? "s" : ""}
                  </span>
                )}
              </div>
            </Card>
          )}

          {/* Referral earnings card */}
          <ReferralBanner />

          <div className="mb-8" />

          {/* Tab content */}

          {/* My Bookings */}
          {activeTab === "bookings" && (
            <div>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold">My Bookings</h2>
                <p className="text-sm text-muted-foreground">
                  {allBookings.length} booking
                  {allBookings.length !== 1 ? "s" : ""}
                </p>
              </div>
              {bookingsLoading ? (
                <BookingsListSkeleton />
              ) : allBookings.length === 0 && matchRequests.length === 0 ? (
                <EmptyState
                  icon={<Calendar className="w-7 h-7 text-muted-foreground" />}
                  title="No bookings yet"
                  description="Start exploring and book your next experience"
                  actions={
                    <>
                      <a href="/stays">
                        <Button
                          variant="outline"
                          className="border-accent text-accent"
                        >
                          Browse Stays <ArrowRight className="w-4 h-4 ml-2" />
                        </Button>
                      </a>
                      <a href="/rides">
                        <Button
                          variant="outline"
                          className="border-accent text-accent"
                        >
                          Browse Rides <ArrowRight className="w-4 h-4 ml-2" />
                        </Button>
                      </a>
                    </>
                  }
                />
              ) : (
                <div className="space-y-6">
                  {allBookings.length > 0 && (
                    <div className="grid gap-4">
                      {stayBookings.map((booking: any) => (
                        <BookingCard
                          key={booking.id}
                          booking={booking}
                          icon={<Home className="w-5 h-5 text-accent" />}
                          label="Furnished Stay"
                          sublabel="Stay Booking"
                          dateLabel1="Check-in"
                          dateLabel2="Check-out"
                          onCancel={() => handleCancelBooking(booking.id)}
                          onPay={() =>
                            initiateBookingPayment.mutate({
                              bookingId: booking.id,
                            })
                          }
                          onConfirmCheckin={() =>
                            confirmCheckin.mutate({ bookingId: booking.id })
                          }
                          onRaiseDispute={() => setDisputeBookingId(booking.id)}
                          isPaying={initiateBookingPayment.isPending}
                          isConfirming={confirmCheckin.isPending}
                        />
                      ))}
                      {rideBookings.map((booking: any) => (
                        <BookingCard
                          key={booking.id}
                          booking={booking}
                          icon={<Car className="w-5 h-5 text-accent" />}
                          label="Vehicle Rental"
                          sublabel={
                            (booking as any).pickupPoint ?? "Ride Booking"
                          }
                          dateLabel1="Pickup"
                          dateLabel2="Return"
                          onCancel={() => handleCancelBooking(booking.id)}
                          onPay={() =>
                            initiateBookingPayment.mutate({
                              bookingId: booking.id,
                            })
                          }
                          onConfirmCheckin={() =>
                            confirmCheckin.mutate({ bookingId: booking.id })
                          }
                          onRaiseDispute={() => setDisputeBookingId(booking.id)}
                          isPaying={initiateBookingPayment.isPending}
                          isConfirming={confirmCheckin.isPending}
                        />
                      ))}
                    </div>
                  )}
                  {matchRequests.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" /> Affix Match
                        Requests
                      </h3>
                      <div className="grid gap-3">
                        {(matchRequests as any[]).map((r: any) => (
                          <Card
                            key={r.id}
                            className="p-4 cursor-pointer hover:shadow-md hover:border-accent/40 transition-all"
                            onClick={() => setLocation("/match")}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                                  {r.type === "stay" ? (
                                    <Home className="w-4 h-4 text-accent" />
                                  ) : (
                                    <Car className="w-4 h-4 text-accent" />
                                  )}
                                </div>
                                <div>
                                  <p className="font-semibold text-sm">
                                    {r.location ||
                                      (r.type === "stay"
                                        ? "Stay Request"
                                        : "Ride Request")}
                                  </p>
                                  <p className="text-xs text-muted-foreground capitalize">
                                    {r.status?.replace(/_/g, " ")} ·{" "}
                                    {r.type === "stay" ? "Stay" : "Ride"}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {r.offerCount > 0 && (
                                  <span className="bg-accent text-white text-xs font-bold px-2 py-0.5 rounded-full">
                                    {r.offerCount} offer
                                    {r.offerCount !== 1 ? "s" : ""}
                                  </span>
                                )}
                                <ArrowRight className="w-4 h-4 text-muted-foreground" />
                              </div>
                            </div>
                          </Card>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* My Stays */}
          {activeTab === "stays" && (
            <div>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold">My Stays</h2>
                <p className="text-sm text-muted-foreground">
                  {stayBookings.length} stay booking
                  {stayBookings.length !== 1 ? "s" : ""}
                </p>
              </div>
              {bookingsLoading ? (
                <BookingsListSkeleton />
              ) : stayBookings.length === 0 ? (
                <EmptyState
                  icon={<Home className="w-7 h-7 text-muted-foreground" />}
                  title="No stay bookings yet"
                  description="Browse luxury furnished properties and book your next getaway"
                  actions={
                    <a href="/stays">
                      <Button className="bg-accent text-white hover:bg-accent/90">
                        Browse Stays <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </a>
                  }
                />
              ) : (
                <div className="grid gap-4">
                  {stayBookings.map((booking: any) => (
                    <BookingCard
                      key={booking.id}
                      booking={booking}
                      icon={<Home className="w-5 h-5 text-accent" />}
                      label="Furnished Stay"
                      sublabel="Stay Booking"
                      dateLabel1="Check-in"
                      dateLabel2="Check-out"
                      onCancel={() => handleCancelBooking(booking.id)}
                      onPay={() =>
                        initiateBookingPayment.mutate({ bookingId: booking.id })
                      }
                      onConfirmCheckin={() =>
                        confirmCheckin.mutate({ bookingId: booking.id })
                      }
                      onRaiseDispute={() => setDisputeBookingId(booking.id)}
                      isPaying={initiateBookingPayment.isPending}
                      isConfirming={confirmCheckin.isPending}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* My Rides */}
          {activeTab === "rides" && (
            <div>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold">My Rides</h2>
                <p className="text-sm text-muted-foreground">
                  {rideBookings.length} ride booking
                  {rideBookings.length !== 1 ? "s" : ""}
                </p>
              </div>
              {bookingsLoading ? (
                <BookingsListSkeleton />
              ) : rideBookings.length === 0 ? (
                <EmptyState
                  icon={<Car className="w-7 h-7 text-muted-foreground" />}
                  title="No ride bookings yet"
                  description="Browse premium vehicles available for rent across Kenya"
                  actions={
                    <a href="/rides">
                      <Button className="bg-accent text-white hover:bg-accent/90">
                        Browse Rides <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </a>
                  }
                />
              ) : (
                <div className="grid gap-4">
                  {rideBookings.map((booking: any) => (
                    <BookingCard
                      key={booking.id}
                      booking={booking}
                      icon={<Car className="w-5 h-5 text-accent" />}
                      label="Vehicle Rental"
                      sublabel={(booking as any).pickupPoint ?? "Ride Booking"}
                      dateLabel1="Pickup"
                      dateLabel2="Return"
                      onCancel={() => handleCancelBooking(booking.id)}
                      onPay={() =>
                        initiateBookingPayment.mutate({ bookingId: booking.id })
                      }
                      onConfirmCheckin={() =>
                        confirmCheckin.mutate({ bookingId: booking.id })
                      }
                      onRaiseDispute={() => setDisputeBookingId(booking.id)}
                      isPaying={initiateBookingPayment.isPending}
                      isConfirming={confirmCheckin.isPending}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* My Orders */}
          {activeTab === "orders" && (
            <div>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold">My Orders</h2>
                <p className="text-sm text-muted-foreground">
                  {orders.length} total
                </p>
              </div>
              {ordersLoading ? (
                <BookingsListSkeleton />
              ) : orders.length === 0 ? (
                <EmptyState
                  icon={
                    <ShoppingBag className="w-7 h-7 text-muted-foreground" />
                  }
                  title="No orders yet"
                  description="Explore Affix Royale Wear and start shopping"
                  actions={
                    <a href="/apparel">
                      <Button className="bg-accent text-white hover:bg-accent/90">
                        Shop Now <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </a>
                  }
                />
              ) : (
                <div className="grid gap-4">
                  {orders.map((order: any) => (
                    <Card
                      key={order.id}
                      className="p-6 border-border hover:shadow-lg transition-shadow"
                    >
                      <div className="flex items-start justify-between mb-4">
                        <div>
                          <h3 className="font-semibold text-foreground mb-1">
                            Order #{order.orderNumber ?? order.id}
                          </h3>
                          <p className="text-sm text-muted-foreground">
                            {new Date(order.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${order.status === "delivered" ? "bg-purple-100 text-purple-700" : order.status === "ready_for_delivery" ? "bg-green-100 text-green-700" : order.status === "cancelled" ? "bg-red-100 text-red-700" : order.status === "shipped" ? "bg-indigo-100 text-indigo-700" : "bg-blue-100 text-blue-700"}`}
                        >
                          {(order.status ?? "pending").replace(/_/g, " ")}
                        </span>
                      </div>
                      <div className="mb-4 pb-4 border-b border-border">
                        <p className="text-sm text-muted-foreground">
                          {order.shippingMethod ?? "Standard Shipping"}
                        </p>
                      </div>
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-lg">
                          {order.total ? ksh(order.total) : "—"}
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          className="border-accent text-accent gap-1.5"
                          onClick={() => setLocation(`/orders/${order.id}`)}
                        >
                          <Package className="w-4 h-4" /> Track Order
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Affix Match */}
          {activeTab === "match" && (
            <div>
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 bg-accent/10 rounded-xl flex items-center justify-center">
                    <Sparkles className="w-5 h-5 text-accent" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold">Affix Match</h2>
                    <p className="text-sm text-muted-foreground">
                      Your personalized bidding requests
                    </p>
                  </div>
                </div>
                <Button
                  className="bg-accent text-white"
                  onClick={() => setLocation("/match")}
                >
                  Open Full Page <ArrowRight className="w-4 h-4 ml-1" />
                </Button>
              </div>

              {matchRequests.length === 0 ? (
                <div className="text-center py-12 border-2 border-dashed border-border rounded-2xl">
                  <Sparkles className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
                  <h3 className="font-semibold mb-1">No requests yet</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Can't find the perfect stay or ride? Post a request and let
                    hosts compete for your booking.
                  </p>
                  <Button
                    className="bg-accent text-white"
                    onClick={() => setLocation("/match")}
                  >
                    <Sparkles className="w-4 h-4 mr-2" /> Post a Request
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {matchRequests.map((r: any) => (
                    <Card
                      key={r.id}
                      className="p-4 cursor-pointer hover:shadow-md transition-all hover:border-accent/40"
                      onClick={() => setLocation("/match")}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                            {r.type === "stay" ? (
                              <Home className="w-4 h-4 text-accent" />
                            ) : (
                              <Car className="w-4 h-4 text-accent" />
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-sm">
                              {r.location ||
                                (r.type === "stay"
                                  ? "Stay Request"
                                  : "Ride Request")}
                            </p>
                            <p className="text-xs text-muted-foreground capitalize">
                              {r.status?.replace(/_/g, " ")}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {r.offerCount > 0 && (
                            <span className="bg-accent text-white text-xs font-bold px-2 py-0.5 rounded-full">
                              {r.offerCount} offer
                              {r.offerCount !== 1 ? "s" : ""}
                            </span>
                          )}
                          <ArrowRight className="w-4 h-4 text-muted-foreground" />
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Payments & Wallet */}
          {activeTab === "wallet" && (
            <div>
              <h2 className="text-2xl font-bold mb-6">Payments & Wallet</h2>

              {/* ── Saved Cards ── */}
              <Card className="p-6 mb-8">
                <div className="flex items-center justify-between mb-1">
                  <h3 className="font-semibold text-lg flex items-center gap-2">
                    💳 Saved Cards
                  </h3>
                  {!showAddCard && (
                    <Button
                      size="sm"
                      onClick={() => setShowAddCard(true)}
                      className="bg-accent text-white hover:bg-accent/90"
                    >
                      + Add Card
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mb-4">
                  Your card details are handled securely by Flutterwave — we
                  never see or store your full card number.
                </p>

                {showAddCard && (
                  <div className="bg-muted/40 rounded-xl p-4 mb-5 space-y-3">
                    <div>
                      <Label className="text-xs">
                        Card Nickname (optional)
                      </Label>
                      <Input
                        className="mt-1"
                        placeholder="e.g. My Visa, Work Card"
                        value={cardNickname}
                        onChange={e => setCardNickname(e.target.value)}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      A small KSh 50 verification charge will be made and
                      immediately refunded to confirm your card.
                    </p>
                    <div className="flex gap-2">
                      <Button
                        className="flex-1 bg-accent text-white hover:bg-accent/90"
                        disabled={
                          !flwPublicKey || saveFromFlutterwave.isPending
                        }
                        onClick={() => {
                          if (!flwPublicKey) {
                            toast.error(
                              "Payment system not configured. Contact support."
                            );
                            return;
                          }
                          const txRef = `affix-cardverify-${user?.id}-${Date.now()}`;
                          const script = document.createElement("script");
                          script.src = "https://checkout.flutterwave.com/v3.js";
                          script.onload = () => {
                            (window as any).FlutterwaveCheckout({
                              public_key: flwPublicKey,
                              tx_ref: txRef,
                              amount: 50,
                              currency: "KES",
                              payment_options: "card",
                              redirect_url: undefined,
                              customer: {
                                email: user?.email ?? "",
                                name: user?.name ?? "Customer",
                              },
                              customizations: {
                                title: "Affix — Add Payment Card",
                                description: "KSh 50 verification (refunded)",
                                logo: "/affix-logo.png",
                              },
                              callback: (data: any) => {
                                (window as any).FlutterwaveCheckout_close?.();
                                if (data.status === "successful") {
                                  saveFromFlutterwave.mutate({
                                    transactionId: data.transaction_id,
                                    txRef: data.tx_ref,
                                    nickname: cardNickname || undefined,
                                  });
                                } else {
                                  toast.error(
                                    "Card verification failed. Please try again."
                                  );
                                }
                              },
                              onclose: () => {},
                            });
                          };
                          document.body.appendChild(script);
                        }}
                      >
                        {saveFromFlutterwave.isPending
                          ? "Saving card…"
                          : "Enter Card Details"}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setShowAddCard(false);
                          setCardNickname("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {savedCards.length === 0 && !showAddCard ? (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    <div className="text-5xl mb-3">💳</div>
                    <p className="font-medium mb-1">No saved cards yet</p>
                    <p className="text-xs">
                      Add a card to pay instantly — like Uber or Glovo
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {savedCards.map((card: any) => {
                      const cardIcons: Record<string, string> = {
                        visa: "💳",
                        mastercard: "🔴",
                        amex: "💠",
                        discover: "🟡",
                        other: "💳",
                      };
                      const isExpired =
                        new Date(card.expiryYear, card.expiryMonth - 1) <
                        new Date();
                      return (
                        <div
                          key={card.id}
                          className={`flex items-center gap-3 p-4 rounded-xl border-2 transition-all ${card.isDefault ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"} ${isExpired ? "opacity-60" : ""}`}
                        >
                          <span className="text-2xl flex-shrink-0">
                            {cardIcons[card.cardType] ?? "💳"}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-semibold text-sm">
                                {card.nickname}
                              </p>
                              {card.isDefault ? (
                                <span className="text-[10px] bg-accent text-white px-2 py-0.5 rounded-full font-bold">
                                  DEFAULT
                                </span>
                              ) : null}
                              {card.flwToken ? (
                                <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-bold">
                                  ACTIVE
                                </span>
                              ) : (
                                <span className="text-[10px] bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full font-bold">
                                  DISPLAY ONLY
                                </span>
                              )}
                              {isExpired ? (
                                <span className="text-[10px] bg-red-100 text-red-600 px-2 py-0.5 rounded-full font-bold">
                                  EXPIRED
                                </span>
                              ) : null}
                            </div>
                            <p className="text-xs text-muted-foreground font-mono mt-0.5">
                              {card.cardType.toUpperCase()} ••••{card.last4} ·{" "}
                              {String(card.expiryMonth).padStart(2, "0")}/
                              {card.expiryYear}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 flex-shrink-0">
                            {!card.isDefault && (
                              <button
                                onClick={() =>
                                  setDefaultCard.mutate({ cardId: card.id })
                                }
                                className="text-xs text-accent hover:underline font-semibold"
                              >
                                Make default
                              </button>
                            )}
                            <button
                              onClick={() => {
                                if (confirm("Remove this card?"))
                                  removeCard.mutate({ cardId: card.id });
                              }}
                              className="text-xs text-destructive hover:underline font-semibold"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              {/* Summary cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                <Card className="p-5 bg-gradient-to-br from-green-50 to-green-100/50 border-green-200">
                  <p className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-2">
                    Total Paid
                  </p>
                  <p className="text-3xl font-bold text-green-800">
                    {ksh(
                      paidBookings.reduce(
                        (sum: number, b: any) =>
                          sum + parseFloat(String(b.totalPrice ?? 0)),
                        0
                      )
                    )}
                  </p>
                  <p className="text-xs text-green-600 mt-2">
                    {paidBookings.length} confirmed booking
                    {paidBookings.length !== 1 ? "s" : ""}
                  </p>
                </Card>
                <Card className="p-5 bg-gradient-to-br from-blue-50 to-blue-100/50 border-blue-200">
                  <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide mb-2">
                    Pending Payment
                  </p>
                  <p className="text-3xl font-bold text-blue-800">
                    {ksh(
                      allBookings
                        .filter((b: any) => b.status === "awaiting_payment")
                        .reduce(
                          (sum: number, b: any) =>
                            sum + parseFloat(String(b.totalPrice ?? 0)),
                          0
                        )
                    )}
                  </p>
                  <p className="text-xs text-blue-600 mt-2">
                    Awaiting your payment
                  </p>
                </Card>
                <Card className="p-5 bg-gradient-to-br from-yellow-50 to-yellow-100/50 border-yellow-200">
                  <p className="text-xs font-semibold text-yellow-700 uppercase tracking-wide mb-2">
                    Cancelled / Refundable
                  </p>
                  <p className="text-3xl font-bold text-yellow-800">
                    {cancelledBookings.length}
                  </p>
                  <p className="text-xs text-yellow-600 mt-2">
                    booking{cancelledBookings.length !== 1 ? "s" : ""} cancelled
                  </p>
                </Card>
              </div>

              {/* Refund Request */}
              <Card className="p-6 border-accent/20 bg-accent/5 mb-8">
                <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                  💸 Request a Refund
                </h3>
                <p className="text-sm text-muted-foreground mb-4">
                  If you have a cancelled booking and are owed a refund, select
                  your preferred payout method below.
                </p>

                {/* Method tabs */}
                <div className="flex gap-2 mb-5">
                  {(["mpesa", "bank"] as const).map(m => (
                    <button
                      key={m}
                      onClick={() => setWithdrawMethod(m)}
                      className={`flex-1 py-2 rounded-lg text-sm font-semibold border-2 transition-all ${withdrawMethod === m ? "border-accent bg-accent text-white" : "border-border text-muted-foreground hover:border-accent/50"}`}
                    >
                      {m === "mpesa" ? "📱 M-Pesa" : "🏦 Bank Transfer"}
                    </button>
                  ))}
                </div>

                <div className="space-y-3">
                  <div>
                    <Label className="text-sm">Refund Amount (KSh)</Label>
                    <Input
                      type="number"
                      placeholder="e.g. 5000"
                      value={refundAmount}
                      onChange={e => setRefundAmount(e.target.value)}
                      className="mt-1"
                      min="100"
                    />
                  </div>

                  {withdrawMethod === "mpesa" ? (
                    <div>
                      <Label className="text-sm">M-Pesa Phone Number</Label>
                      <Input
                        placeholder="07XXXXXXXX or 01XXXXXXXX"
                        value={mpesaPhone}
                        onChange={e => setMpesaPhone(e.target.value)}
                        className="mt-1"
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        M-Pesa refund will be sent within 24–48 hours.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <Label className="text-sm">Bank Name</Label>
                        <Input
                          placeholder="e.g. KCB, Equity, Cooperative"
                          value={bankDetails.bankName}
                          onChange={e =>
                            setBankDetails(d => ({
                              ...d,
                              bankName: e.target.value,
                            }))
                          }
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label className="text-sm">Account Name</Label>
                        <Input
                          placeholder="Name on the account"
                          value={bankDetails.accountName}
                          onChange={e =>
                            setBankDetails(d => ({
                              ...d,
                              accountName: e.target.value,
                            }))
                          }
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label className="text-sm">Account Number</Label>
                        <Input
                          placeholder="Account number"
                          value={bankDetails.accountNumber}
                          onChange={e =>
                            setBankDetails(d => ({
                              ...d,
                              accountNumber: e.target.value,
                            }))
                          }
                          className="mt-1"
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Bank refunds are processed within 1–3 business days.
                      </p>
                    </div>
                  )}

                  <Button
                    className="w-full bg-accent text-white hover:bg-accent/90 mt-2"
                    onClick={handleRefundRequest}
                  >
                    Submit Refund Request
                  </Button>
                </div>
              </Card>

              {/* Payment history */}
              <div>
                <h3 className="text-lg font-semibold mb-4">Payment History</h3>
                {allBookings.length === 0 ? (
                  <Card className="p-8 text-center border-dashed">
                    <p className="text-muted-foreground">
                      No payment history yet.
                    </p>
                  </Card>
                ) : (
                  <div className="space-y-3">
                    {allBookings.map((b: any) => (
                      <Card
                        key={b.id}
                        className="p-4 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 bg-accent/10 rounded-lg flex items-center justify-center">
                            {b.type === "stay" ? (
                              <Home className="w-4 h-4 text-accent" />
                            ) : (
                              <Car className="w-4 h-4 text-accent" />
                            )}
                          </div>
                          <div>
                            <p className="font-medium text-sm capitalize">
                              {b.type} Booking #{b.id}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {new Date(b.startDate).toLocaleDateString()} →{" "}
                              {new Date(b.endDate).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-sm">
                            {b.totalPrice ? ksh(b.totalPrice) : "—"}
                          </p>
                          <span
                            className={`text-xs px-2 py-0.5 rounded-full font-semibold ${STATUS_COLOR[b.status] ?? "bg-gray-100 text-gray-600"}`}
                          >
                            {(b.status ?? "pending").replace(/_/g, " ")}
                          </span>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Special Request — bottom */}
          <div className="mt-12">
            <AffixMatchBanner />
          </div>
        </div>
      </div>
    </div>
  );
}
