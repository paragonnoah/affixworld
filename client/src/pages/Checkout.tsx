import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import PremiumHeader from "@/components/PremiumHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Lock, ShieldCheck, Store, Truck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { ksh } from "@/lib/currency";
import {
  PesapalCheckout,
  type PesapalFields,
} from "@/components/PesapalCheckout";
import { SHIPPING_ZONES, FREE_SHIPPING_THRESHOLD } from "@/lib/shipping";

export default function Checkout() {
  const [, setLocation] = useLocation();
  const [paymentFields, setPaymentFields] = useState<PesapalFields | null>(
    null
  );

  // Email payment link flow (?orderId=X)
  const [emailOrderId, setEmailOrderId] = useState<number | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("orderId");
    if (id) {
      const n = parseInt(id);
      if (!isNaN(n)) setEmailOrderId(n);
    }
  }, []);

  const { data: me } = trpc.auth.me.useQuery();
  const { data: savedCardsRaw = [] } = trpc.cards.getCards.useQuery();
  const savedCards = savedCardsRaw as any[];
  const defaultCard =
    savedCards.find((c: any) => c.isDefault) ?? savedCards[0] ?? null;
  const { data: cartItems = [] } = trpc.cart.getItems.useQuery(undefined, {
    enabled: !emailOrderId,
  });
  const { data: existingOrder } = trpc.orders.getById.useQuery(
    { id: emailOrderId! },
    { enabled: !!emailOrderId }
  );
  const { data: existingItems = [] } = trpc.orders.getItems.useQuery(
    { orderId: emailOrderId! },
    { enabled: !!emailOrderId }
  );

  // Form state — only what we actually need beyond profile
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [county, setCounty] = useState("");
  const [zip, setZip] = useState("");
  const [selectedZoneId, setSelectedZoneId] = useState("pickup");

  const selectedZone = SHIPPING_ZONES.find(z => z.id === selectedZoneId)!;
  const isDelivery = selectedZone.type === "delivery";

  // Pre-fill phone from profile
  useEffect(() => {
    if (me) setPhone((me as any).phone ?? "");
  }, [me]);

  // Pre-fill from existing order when coming via email link
  useEffect(() => {
    if (existingOrder) {
      const zone = SHIPPING_ZONES.find(
        z => z.label === existingOrder.shippingMethod
      );
      if (zone) setSelectedZoneId(zone.id);
      if (
        existingOrder.shippingAddress &&
        existingOrder.shippingAddress !== "In Store Pick Up"
      ) {
        const parts = existingOrder.shippingAddress
          .split(",")
          .map((s: string) => s.trim());
        if (parts[0]) setAddress(parts[0]);
        if (parts[1]) setCity(parts[1]);
        if (parts[2]) {
          const last = parts[2];
          const spIdx = last.lastIndexOf(" ");
          if (spIdx > 0 && /^\d/.test(last.substring(spIdx + 1))) {
            setCounty(last.substring(0, spIdx));
            setZip(last.substring(spIdx + 1));
          } else {
            setCounty(last);
          }
        }
      }
    }
  }, [existingOrder]);

  const subtotal =
    emailOrderId && existingOrder
      ? parseFloat(String(existingOrder.subtotal))
      : (cartItems as any[]).reduce(
          (sum: number, item: any) => sum + item.price * item.quantity,
          0
        );
  const zoneBaseCost =
    emailOrderId && existingOrder
      ? parseFloat(String(existingOrder.shippingCost ?? 0))
      : selectedZone.cost;
  // Free shipping for orders >= KSh 21,000 (delivery zones only; pickup is always free)
  const freeShippingApplied =
    !emailOrderId &&
    selectedZone.type === "delivery" &&
    subtotal >= FREE_SHIPPING_THRESHOLD;
  const shippingCost = freeShippingApplied ? 0 : zoneBaseCost;
  const waivedShippingCost = freeShippingApplied ? zoneBaseCost : 0;
  const total = subtotal + shippingCost;

  const initiateMutation = trpc.payments.initiateOrderPayment.useMutation({
    onSuccess: fields => setPaymentFields(fields),
    onError: e => toast.error(e.message ?? "Could not initiate payment"),
  });

  const createOrderMutation = trpc.orders.create.useMutation({
    onSuccess: order => {
      const shippingAddress = isDelivery
        ? `${address}, ${city}, ${county} ${zip}`.trim()
        : "In Store Pick Up";
      initiateMutation.mutate({
        orderId: order.orderId,
        phone: phone || undefined,
        address: shippingAddress,
        postalCode: zip || "00100",
      });
    },
    onError: () => toast.error("Failed to create order. Please try again."),
  });

  const handlePay = () => {
    if (!me) {
      toast.error("Please sign in to continue");
      window.location.href = "/login";
      return;
    }
    if (isDelivery && (!address || !city || !county)) {
      toast.error("Please fill in your delivery address");
      return;
    }

    const shippingAddress = isDelivery
      ? `${address}, ${city}, ${county} ${zip}`.trim()
      : "In Store Pick Up";

    if (emailOrderId) {
      initiateMutation.mutate({
        orderId: emailOrderId,
        phone: phone || undefined,
        address: shippingAddress,
        postalCode: zip || "00100",
      });
    } else {
      if ((cartItems as any[]).length === 0) {
        toast.error("Your cart is empty");
        return;
      }
      createOrderMutation.mutate({
        items: (cartItems as any[]).map((item: any) => ({
          productId: item.productId,
          quantity: item.quantity,
          size: item.size,
          color: item.color,
        })),
        shippingAddress,
        shippingMethod: selectedZone.label,
        shippingCost,
        waivedShippingCost:
          waivedShippingCost > 0 ? waivedShippingCost : undefined,
        contactPhone: phone || undefined,
        contactEmail: me.email || undefined,
      });
    }
  };

  const isPending = createOrderMutation.isPending || initiateMutation.isPending;

  if (paymentFields) {
    return <PesapalCheckout fields={paymentFields} />;
  }

  const displayItems = (emailOrderId ? existingItems : cartItems) as any[];

  return (
    <div className="min-h-screen bg-background">
      <PremiumHeader />

      <div className="border-b bg-background">
        <div className="container flex items-center justify-between h-12">
          <button
            onClick={() => setLocation("/cart")}
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Cart</span>
          </button>
          <span className="text-sm font-semibold">Checkout</span>
        </div>
      </div>

      <div className="container py-8">
        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            {/* Logged-in profile card */}
            {me && (
              <div className="flex items-center gap-3 p-4 bg-muted/30 rounded-xl border border-border">
                <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center flex-shrink-0">
                  {(me as any).profileImage ? (
                    <img
                      src={(me as any).profileImage}
                      alt=""
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    <span className="font-bold text-accent text-sm">
                      {(me.name ?? "U")[0].toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{me.name}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {me.email}
                  </p>
                </div>
                <div className="ml-auto flex items-center gap-1 text-xs text-green-600">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verified</span>
                </div>
              </div>
            )}

            {/* Saved card hint */}
            {defaultCard &&
              (() => {
                const icons: Record<string, string> = {
                  visa: "💳",
                  mastercard: "🔴",
                  amex: "💠",
                  discover: "🟡",
                  other: "💳",
                };
                return (
                  <div className="flex items-center gap-3 p-3.5 bg-accent/5 border border-accent/20 rounded-xl">
                    <span className="text-xl">
                      {icons[defaultCard.cardType] ?? "💳"}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold">
                        {defaultCard.nickname}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {defaultCard.cardType.charAt(0).toUpperCase() +
                          defaultCard.cardType.slice(1)}{" "}
                        ••••{defaultCard.last4} · Exp{" "}
                        {String(defaultCard.expiryMonth).padStart(2, "0")}/
                        {defaultCard.expiryYear}
                      </p>
                    </div>
                    <span className="text-xs bg-accent text-white px-2 py-0.5 rounded-full font-bold flex-shrink-0">
                      DEFAULT
                    </span>
                  </div>
                );
              })()}

            {/* Phone field */}
            <div>
              <Label className="text-sm font-semibold mb-2 block">
                Phone (for delivery updates)
              </Label>
              <Input
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="+254 7xx xxx xxx"
                type="tel"
              />
            </div>

            {/* Shipping method */}
            {!emailOrderId && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-lg font-semibold">Shipping Method</h3>
                  {freeShippingApplied ? (
                    <span className="text-xs font-semibold text-green-600 bg-green-50 border border-green-200 rounded-full px-3 py-1">
                      🎉 Free Shipping Applied!
                    </span>
                  ) : (
                    subtotal > 0 && (
                      <span className="text-xs text-muted-foreground">
                        Free shipping on orders KSh{" "}
                        {FREE_SHIPPING_THRESHOLD.toLocaleString()}+
                      </span>
                    )
                  )}
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {SHIPPING_ZONES.map(zone => (
                    <label
                      key={zone.id}
                      className={`flex items-center justify-between p-3.5 rounded-xl border-2 cursor-pointer transition-colors ${
                        selectedZoneId === zone.id
                          ? "border-accent bg-accent/5"
                          : "border-border hover:border-accent/40"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="radio"
                          name="shippingZone"
                          value={zone.id}
                          checked={selectedZoneId === zone.id}
                          onChange={() => setSelectedZoneId(zone.id)}
                          className="w-4 h-4 flex-shrink-0 accent-[#E8460A]"
                        />
                        {zone.type === "pickup" ? (
                          <Store className="w-4 h-4 text-accent flex-shrink-0" />
                        ) : (
                          <Truck className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                        )}
                        <span className="text-sm font-medium">
                          {zone.label}
                        </span>
                      </div>
                      <span
                        className={`text-sm font-bold flex-shrink-0 ml-4 ${zone.cost === 0 ? "text-green-600" : "text-foreground"}`}
                      >
                        {zone.cost === 0 ? "FREE" : ksh(zone.cost)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Existing order shipping info */}
            {emailOrderId && existingOrder && (
              <div className="p-4 bg-muted/30 rounded-xl border border-border text-sm">
                <p className="font-semibold mb-1">
                  Shipping: {existingOrder.shippingMethod}
                </p>
                <p className="text-muted-foreground">
                  {existingOrder.shippingAddress}
                </p>
              </div>
            )}

            {/* Delivery address (only for delivery zones, not email-link orders) */}
            {isDelivery && !emailOrderId && (
              <div className="space-y-4 p-5 bg-muted/30 rounded-xl border border-border">
                <h3 className="font-semibold text-sm flex items-center gap-2">
                  <Truck className="w-4 h-4 text-accent" /> Delivery Address
                </h3>
                <div>
                  <Label className="text-sm font-semibold mb-2 block">
                    Street Address *
                  </Label>
                  <Input
                    value={address}
                    onChange={e => setAddress(e.target.value)}
                    placeholder="123 Moi Avenue"
                  />
                </div>
                <div className="grid md:grid-cols-3 gap-4">
                  <div>
                    <Label className="text-sm font-semibold mb-2 block">
                      City *
                    </Label>
                    <Input
                      value={city}
                      onChange={e => setCity(e.target.value)}
                      placeholder="Nairobi"
                    />
                  </div>
                  <div>
                    <Label className="text-sm font-semibold mb-2 block">
                      County *
                    </Label>
                    <Input
                      value={county}
                      onChange={e => setCounty(e.target.value)}
                      placeholder="Nairobi"
                    />
                  </div>
                  <div>
                    <Label className="text-sm font-semibold mb-2 block">
                      Postal Code
                    </Label>
                    <Input
                      value={zip}
                      onChange={e => setZip(e.target.value)}
                      placeholder="00100"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Pickup info */}
            {!isDelivery && !emailOrderId && (
              <div className="p-4 bg-green-50 border border-green-200 rounded-xl">
                <div className="flex items-start gap-3">
                  <Store className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-green-900 text-sm">
                      In-Store Pick Up — Free
                    </p>
                    <p className="text-xs text-green-700 mt-1">
                      Your order will be ready once customized (3–7 days). We'll
                      notify you.
                      <br />
                      <strong>Working hours:</strong> Mon–Sat, 9am–6pm
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Security badge */}
            <div className="flex items-center gap-2 p-3 bg-blue-50 border border-blue-200 rounded-xl">
              <ShieldCheck className="w-5 h-5 text-blue-600 flex-shrink-0" />
              <p className="text-xs text-blue-800">
                <strong>Secured by PesaPal.</strong> Available mobile-money and
                card options will appear on the next screen.
              </p>
            </div>

            {/* Pay button */}
            <Button
              onClick={handlePay}
              disabled={isPending}
              className="w-full bg-accent text-white hover:bg-accent/90 text-base py-6 rounded-2xl shadow-lg"
              size="lg"
            >
              {isPending
                ? "Preparing payment…"
                : `💳 Pay ${ksh(total)} Securely`}
            </Button>

            <p className="text-xs text-center text-muted-foreground flex items-center justify-center gap-1">
              <Lock className="w-3 h-3" /> Secure checkout · PesaPal Payment
              Gateway
            </p>
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-1">
            <Card className="card-premium p-6 sticky top-24">
              <h3 className="text-xl font-display font-semibold mb-4">
                Order Summary
              </h3>
              <div className="space-y-3 mb-4">
                {displayItems.map((item: any) => (
                  <div
                    key={
                      item.id ??
                      `${item.productId}-${item.size ?? ""}-${item.color ?? ""}`
                    }
                    className="flex justify-between text-sm"
                  >
                    <div>
                      <div className="font-semibold">
                        {item.name ?? `Item #${item.productId}`}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {item.size && `Size: ${item.size}`}
                        {item.size && item.color ? " · " : ""}
                        {item.color && `Color: ${item.color}`} × {item.quantity}
                      </div>
                    </div>
                    <div className="font-semibold text-right">
                      {ksh(
                        (item.price ??
                          parseFloat(String(item.pricePerUnit ?? 0))) *
                          item.quantity
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="border-t pt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span>{ksh(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Shipping</span>
                  <span
                    className={
                      shippingCost === 0 ? "text-green-600 font-semibold" : ""
                    }
                  >
                    {freeShippingApplied ? (
                      <span>
                        FREE{" "}
                        <span className="line-through text-muted-foreground font-normal">
                          {ksh(zoneBaseCost)}
                        </span>
                      </span>
                    ) : shippingCost === 0 ? (
                      "Free"
                    ) : (
                      ksh(shippingCost)
                    )}
                  </span>
                </div>
                <div className="border-t pt-2 flex justify-between font-display font-bold text-lg">
                  <span>Total</span>
                  <span>{ksh(total)}</span>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t space-y-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-green-500 flex-shrink-0" />
                  <span>Free returns within 30 days</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-green-500 flex-shrink-0" />
                  <span>Premium packaging</span>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
